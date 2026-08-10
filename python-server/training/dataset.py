"""
training/dataset.py
===================
Dataset loading and augmentation for the CropShield PlantDoc pipeline.

This module wraps ``torchvision.datasets.ImageFolder`` and returns
pre-configured ``DataLoader`` instances for training and validation.

Directory layout expected under ``data/PlantDoc/``:
    data/PlantDoc/
    ├── train/
    │   ├── Apple___Scab/
    │   │   ├── image001.jpg
    │   │   └── …
    │   └── Tomato___Early_Blight/
    │       └── …
    └── test/
        ├── Apple___Scab/
        └── …

Usage:
    from training.dataset import get_train_loader, get_validation_loader

    train_loader = get_train_loader()
    val_loader   = get_validation_loader()
    num_classes  = len(train_loader.dataset.classes)

If the dataset is provided as a flat ``data/<ClassName>/*.jpg`` layout,
the module will automatically create an 80/20 stratified split.
"""

import logging
import random
from pathlib import Path
from typing import Optional

from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision.datasets import ImageFolder
from torchvision import datasets, transforms

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# ImageNet normalization constants
# ---------------------------------------------------------------------------
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD  = [0.229, 0.224, 0.225]

# ---------------------------------------------------------------------------
# Paths (resolved relative to this file → python-server/data/PlantDoc/)
# ---------------------------------------------------------------------------
_SERVER_ROOT = Path(__file__).resolve().parent.parent
_DATA_ROOT   = _SERVER_ROOT / "data" / "PlantDoc"

TRAIN_DIR = _DATA_ROOT / "train"
TEST_DIR  = _DATA_ROOT / "test"
FLAT_DATA_ROOT = _SERVER_ROOT / "data"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


# ---------------------------------------------------------------------------
# Transform factories
# ---------------------------------------------------------------------------

def _build_train_transforms() -> transforms.Compose:
    """
    Return data-augmentation transforms for the training split.

    Augmentations applied (in order):
        1. RandomResizedCrop  – crops 80-100 % of image area and resizes to 224×224
        2. RandomHorizontalFlip
        3. RandomRotation(20°)
        4. ColorJitter        – brightness, contrast, saturation, hue
        5. ToTensor           – scales pixels to [0, 1]
        6. Normalize          – ImageNet mean/std

    Returns:
        ``transforms.Compose`` pipeline for training.
    """
    return transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.8, 1.0)),
        transforms.RandomHorizontalFlip(p=0.5),
        transforms.RandomRotation(degrees=20),
        transforms.ColorJitter(
            brightness=0.2,
            contrast=0.2,
            saturation=0.2,
            hue=0.1,
        ),
        transforms.ToTensor(),
        transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
    ])


def _build_val_transforms() -> transforms.Compose:
    """
    Return deterministic transforms for the validation/test split.

    Steps:
        1. Resize to 224×224
        2. ToTensor
        3. Normalize (ImageNet mean/std)

    Returns:
        ``transforms.Compose`` pipeline for validation.
    """
    return transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
    ])


# ---------------------------------------------------------------------------
# Dataset validation helpers
# ---------------------------------------------------------------------------

def _validate_image_folder(folder: Path, split_name: str) -> None:
    """
    Validate that *folder* exists, is non-empty, and contains at least one class sub-folder.

    Args:
        folder:     Absolute path to the image folder (train or test).
        split_name: Human-readable name of the split (e.g. ``'train'``).

    Raises:
        FileNotFoundError: If *folder* does not exist.
        ValueError:        If *folder* is empty or has no valid class sub-directories.
    """
    if not folder.exists():
        raise FileNotFoundError(
            f"[Dataset] The {split_name} directory was not found:\n"
            f"  Expected path: {folder}\n"
            f"  Please place your PlantDoc {split_name} data at this location.\n"
            f"  Structure: data/PlantDoc/{split_name}/<ClassName>/<image>.jpg"
        )

    class_dirs = [d for d in folder.iterdir() if d.is_dir()]
    if not class_dirs:
        raise ValueError(
            f"[Dataset] The {split_name} directory exists but contains no class folders:\n"
            f"  Path: {folder}\n"
            f"  Each disease class must be its own sub-directory."
        )

    logger.debug(
        "Validated %s split: %d class folder(s) found in '%s'.",
        split_name,
        len(class_dirs),
        folder,
    )


def _safe_loader(path: str) -> Image.Image:
    """
    PIL image loader with graceful error handling for corrupted files.

    Args:
        path: Filesystem path to the image file.

    Returns:
        An RGB ``PIL.Image`` object.

    Raises:
        OSError: Propagated after logging, so DataLoader can skip the sample.
    """
    try:
        img = Image.open(path)
        return img.convert("RGB")
    except Exception as exc:
        logger.warning("Skipping corrupted image '%s': %s", path, exc)
        raise


def _is_image_file(path: Path) -> bool:
    return path.suffix.lower() in IMAGE_EXTENSIONS


def _resolve_dataset_root(root: Optional[Path] = None) -> Path:
    candidate = root or _DATA_ROOT
    if (candidate / "train").is_dir() and (candidate / "test").is_dir():
        return candidate
    return root or FLAT_DATA_ROOT


def _class_directories(folder: Path) -> list[Path]:
    return [entry for entry in folder.iterdir() if entry.is_dir()]


def _stratified_split_indices(
    labels: list[int],
    test_size: float = 0.2,
    random_state: int = 42,
) -> tuple[list[int], list[int]]:
    rng = random.Random(random_state)
    label_to_indices: dict[int, list[int]] = {}

    for index, label in enumerate(labels):
        label_to_indices.setdefault(label, []).append(index)

    train_indices: list[int] = []
    test_indices: list[int] = []

    for label, indices in label_to_indices.items():
        shuffled = indices[:]
        rng.shuffle(shuffled)

        if len(shuffled) == 1:
            train_indices.extend(shuffled)
            continue

        test_count = max(1, int(round(len(shuffled) * test_size)))
        if test_count >= len(shuffled):
            test_count = len(shuffled) - 1

        test_indices.extend(shuffled[:test_count])
        train_indices.extend(shuffled[test_count:])

    rng.shuffle(train_indices)
    rng.shuffle(test_indices)
    return train_indices, test_indices


def _scan_flat_dataset(root: Path) -> tuple[list[str], list[int], list[str]]:
    class_dirs = sorted(_class_directories(root), key=lambda path: path.name.lower())
    if not class_dirs:
        raise ValueError(
          f"[Dataset] No class folders were found in '{root}'. "
          "Expected data/<ClassName>/<image>.jpg"
        )

    classes = [directory.name for directory in class_dirs]
    samples: list[str] = []
    labels: list[int] = []

    for label, class_dir in enumerate(class_dirs):
        image_paths = sorted(
            path for path in class_dir.rglob("*") if path.is_file() and _is_image_file(path)
        )
        if not image_paths:
            logger.warning("No images found for class '%s' in '%s'", class_dir.name, class_dir)
            continue

        for image_path in image_paths:
            samples.append(str(image_path))
            labels.append(label)

    if not samples:
        raise ValueError(
            f"[Dataset] No image files were found under '{root}'. "
            "Expected image extensions: jpg, jpeg, png, bmp, webp."
        )

    return samples, labels, classes


class SplitImageDataset(Dataset):
    def __init__(
        self,
        samples: list[str],
        labels: list[int],
        classes: list[str],
        transform=None,
    ) -> None:
        self.samples = samples
        self.labels = labels
        self.classes = classes
        self.transform = transform

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, index: int):
        image = _safe_loader(self.samples[index])
        label = self.labels[index]

        if self.transform is not None:
            image = self.transform(image)

        return image, label


def _build_split_datasets(
    root: Path,
    test_size: float = 0.2,
    random_state: int = 42,
) -> tuple[SplitImageDataset, SplitImageDataset]:
    samples, labels, classes = _scan_flat_dataset(root)

    train_indices, test_indices = _stratified_split_indices(
        labels,
        test_size=test_size,
        random_state=random_state,
    )

    train_samples = [samples[index] for index in train_indices]
    train_labels = [labels[index] for index in train_indices]
    test_samples = [samples[index] for index in test_indices]
    test_labels = [labels[index] for index in test_indices]

    train_dataset = SplitImageDataset(
        train_samples,
        train_labels,
        classes,
        transform=_build_train_transforms(),
    )
    test_dataset = SplitImageDataset(
        test_samples,
        test_labels,
        classes,
        transform=_build_val_transforms(),
    )
    return train_dataset, test_dataset


# ---------------------------------------------------------------------------
# Public loader factories
# ---------------------------------------------------------------------------

def get_train_loader(
    batch_size: int = 32,
    num_workers: int = 4,
    pin_memory: bool = True,
    train_dir: Optional[Path] = None,
) -> DataLoader:
    """
    Build and return a ``DataLoader`` for the training split.

    The underlying dataset is ``torchvision.datasets.ImageFolder``.
    Class labels are inferred automatically from sub-directory names.

    Args:
        batch_size:  Number of samples per mini-batch. Defaults to 32.
        num_workers: Number of worker processes for data loading. Defaults to 4.
        pin_memory:  If ``True``, pins memory for faster GPU transfers. Defaults to ``True``.
        train_dir:   Override the default training directory path.

    Returns:
        A shuffled ``DataLoader`` over the training dataset.

    Raises:
        FileNotFoundError: If the train directory is missing.
        ValueError:        If the train directory has no class sub-folders.
    """
    folder = train_dir or TRAIN_DIR

    if folder.is_dir():
        _validate_image_folder(folder, "train")
        dataset = ImageFolder(
            root=str(folder),
            transform=_build_train_transforms(),
            loader=_safe_loader,
        )
    else:
        dataset, _ = _build_split_datasets(_resolve_dataset_root(train_dir))

    logger.info(
        "Train dataset loaded  |  Classes: %d  |  Samples: %d",
        len(dataset.classes),
        len(dataset),
    )

    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=True,
        num_workers=num_workers,
        pin_memory=pin_memory,
        drop_last=False,
    )


def get_validation_loader(
    batch_size: int = 32,
    num_workers: int = 4,
    pin_memory: bool = True,
    test_dir: Optional[Path] = None,
) -> DataLoader:
    """
    Build and return a ``DataLoader`` for the validation/test split.

    Args:
        batch_size:  Number of samples per mini-batch. Defaults to 32.
        num_workers: Number of worker processes for data loading. Defaults to 4.
        pin_memory:  If ``True``, pins memory for faster GPU transfers.
        test_dir:    Override the default test directory path.

    Returns:
        A non-shuffled ``DataLoader`` over the validation dataset.

    Raises:
        FileNotFoundError: If the test directory is missing.
        ValueError:        If the test directory has no class sub-folders.
    """
    folder = test_dir or TEST_DIR

    if folder.is_dir():
        _validate_image_folder(folder, "test")
        dataset = ImageFolder(
            root=str(folder),
            transform=_build_val_transforms(),
            loader=_safe_loader,
        )
    else:
        _, dataset = _build_split_datasets(_resolve_dataset_root(test_dir))

    logger.info(
        "Validation dataset loaded  |  Classes: %d  |  Samples: %d",
        len(dataset.classes),
        len(dataset),
    )

    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=False,
        num_workers=num_workers,
        pin_memory=pin_memory,
        drop_last=False,
    )
