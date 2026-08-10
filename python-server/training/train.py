"""
training/train.py
=================
CropShield — Production Training Script
========================================

Entry point for end-to-end model training.

Run with:
    python training/train.py

What this script does:
    1. Detects GPU / CPU automatically and prints device info.
    2. Loads the PlantDoc dataset (train + validation splits).
    3. Prints dataset statistics and class names.
    4. Initialises EfficientNet-B0 with ImageNet pretrained weights.
    5. Trains for 25 epochs with:
         - CrossEntropyLoss
         - AdamW optimiser (lr=1e-4)
         - tqdm progress bars
    6. On every validation accuracy improvement:
         - Saves  models/best_model.pth
         - Saves  app/classes.json
    7. Prints Best Accuracy and Total Training Time.

Outputs:
    models/best_model.pth  — Best model checkpoint
    app/classes.json       — Class index → label mapping
"""

import json
import logging
import sys
import time
from pathlib import Path

import torch
import torch.nn as nn
from torch.optim import AdamW
from torch.utils.data import DataLoader
from tqdm import tqdm

# Ensure the package root (python-server/) is on sys.path so that
# ``from training.xxx import …`` works when called directly.
_SERVER_ROOT = Path(__file__).resolve().parent.parent
if str(_SERVER_ROOT) not in sys.path:
    sys.path.insert(0, str(_SERVER_ROOT))

from training.dataset import get_train_loader, get_validation_loader
from training.model import create_model
from training.utils import (
    calculate_accuracy,
    format_time,
    load_checkpoint,
    save_checkpoint,
    set_seed,
)

# ---------------------------------------------------------------------------
# Logging configuration
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger("cropshield.train")

# ---------------------------------------------------------------------------
# Hyper-parameters
# ---------------------------------------------------------------------------
NUM_EPOCHS:   int   = 25
LEARNING_RATE: float = 1e-4
BATCH_SIZE:   int   = 32
SEED:         int   = 42

# ---------------------------------------------------------------------------
# Output paths (relative to python-server/)
# ---------------------------------------------------------------------------
MODELS_DIR      = _SERVER_ROOT / "models"
BEST_MODEL_PATH = MODELS_DIR / "best_model.pth"
CLASSES_JSON    = _SERVER_ROOT / "app" / "classes.json"


# ---------------------------------------------------------------------------
# Device setup
# ---------------------------------------------------------------------------

def setup_device() -> torch.device:
    """
    Detect and return the best available compute device.

    Prints human-readable info about the selected device, including the
    GPU model name when CUDA is available.

    Returns:
        A ``torch.device`` pointing to ``cuda`` or ``cpu``.
    """
    if torch.cuda.is_available():
        device = torch.device("cuda")
        gpu_name = torch.cuda.get_device_name(0)
        vram_gb  = torch.cuda.get_device_properties(0).total_memory / 1e9
        logger.info("🚀 GPU detected: %s  (VRAM: %.1f GB)", gpu_name, vram_gb)
    else:
        device = torch.device("cpu")
        logger.warning(
            "⚠️  No GPU found — training on CPU. "
            "This will be significantly slower."
        )
    return device


# ---------------------------------------------------------------------------
# Dataset helpers
# ---------------------------------------------------------------------------

def print_dataset_statistics(
    train_loader: DataLoader,
    val_loader: DataLoader,
) -> None:
    """
    Print a formatted summary of dataset sizes, class count, and class names.

    Args:
        train_loader: DataLoader wrapping the training ImageFolder.
        val_loader:   DataLoader wrapping the validation ImageFolder.
    """
    train_dataset = train_loader.dataset
    val_dataset   = val_loader.dataset
    class_names   = train_dataset.classes  # type: ignore[attr-defined]
    num_classes   = len(class_names)

    separator = "─" * 60
    print(f"\n{separator}")
    print("  DATASET STATISTICS")
    print(separator)
    print(f"  Train samples      : {len(train_dataset):>6,}")
    print(f"  Validation samples : {len(val_dataset):>6,}")
    print(f"  Number of classes  : {num_classes:>6,}")
    print(separator)
    print("\n  CLASS NAMES:")
    for idx, name in enumerate(class_names):
        print(f"    [{idx:>3}]  {name}")
    print(f"{separator}\n")


# ---------------------------------------------------------------------------
# Training epoch
# ---------------------------------------------------------------------------

def train_one_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: torch.optim.Optimizer,
    device: torch.device,
    epoch: int,
    total_epochs: int,
) -> float:
    """
    Run a single training epoch.

    Args:
        model:        The neural network in training mode.
        loader:       Training DataLoader.
        criterion:    Loss function (CrossEntropyLoss).
        optimizer:    AdamW optimiser instance.
        device:       Compute device.
        epoch:        Current epoch number (0-indexed).
        total_epochs: Total number of training epochs.

    Returns:
        Mean training loss over all batches in this epoch.
    """
    model.train()
    total_loss = 0.0
    num_batches = 0

    desc = f"  Epoch [{epoch + 1:>2}/{total_epochs}] Train"
    with tqdm(loader, desc=desc, unit="batch", leave=False, ncols=90) as pbar:
        for images, labels in pbar:
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)

            optimizer.zero_grad()
            outputs = model(images)
            loss    = criterion(outputs, labels)
            loss.backward()
            optimizer.step()

            total_loss += loss.item()
            num_batches += 1
            pbar.set_postfix(loss=f"{loss.item():.4f}")

    return total_loss / num_batches if num_batches > 0 else 0.0


# ---------------------------------------------------------------------------
# Validation epoch
# ---------------------------------------------------------------------------

def validate_one_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
    epoch: int,
    total_epochs: int,
) -> tuple[float, float]:
    """
    Run a single validation epoch (no gradient computation).

    Args:
        model:        The neural network in eval mode.
        loader:       Validation DataLoader.
        criterion:    Loss function (CrossEntropyLoss).
        device:       Compute device.
        epoch:        Current epoch number (0-indexed).
        total_epochs: Total number of training epochs.

    Returns:
        A tuple of (mean_val_loss, mean_val_accuracy).
    """
    model.eval()
    total_loss    = 0.0
    total_correct = 0
    total_samples = 0
    num_batches   = 0

    desc = f"  Epoch [{epoch + 1:>2}/{total_epochs}]   Val "
    with torch.no_grad():
        with tqdm(loader, desc=desc, unit="batch", leave=False, ncols=90) as pbar:
            for images, labels in pbar:
                images = images.to(device, non_blocking=True)
                labels = labels.to(device, non_blocking=True)

                outputs = model(images)
                loss    = criterion(outputs, labels)

                total_loss    += loss.item()
                num_batches   += 1

                _, predicted   = torch.max(outputs, dim=1)
                total_correct += (predicted == labels).sum().item()
                total_samples += labels.size(0)

                running_acc = total_correct / total_samples
                pbar.set_postfix(loss=f"{loss.item():.4f}", acc=f"{running_acc:.4f}")

    mean_loss = total_loss    / num_batches   if num_batches   > 0 else 0.0
    mean_acc  = total_correct / total_samples if total_samples > 0 else 0.0
    return mean_loss, mean_acc


def evaluate_model(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
) -> tuple[float, float]:
    """Run a final evaluation pass on the held-out split."""
    model.eval()
    total_loss = 0.0
    total_correct = 0
    total_samples = 0
    num_batches = 0

    with torch.no_grad():
        with tqdm(loader, desc="  Final Test", unit="batch", leave=False, ncols=90) as pbar:
            for images, labels in pbar:
                images = images.to(device, non_blocking=True)
                labels = labels.to(device, non_blocking=True)

                outputs = model(images)
                loss = criterion(outputs, labels)

                total_loss += loss.item()
                num_batches += 1

                _, predicted = torch.max(outputs, dim=1)
                total_correct += (predicted == labels).sum().item()
                total_samples += labels.size(0)

                running_acc = total_correct / total_samples
                pbar.set_postfix(loss=f"{loss.item():.4f}", acc=f"{running_acc:.4f}")

    mean_loss = total_loss / num_batches if num_batches > 0 else 0.0
    mean_acc = total_correct / total_samples if total_samples > 0 else 0.0
    return mean_loss, mean_acc


# ---------------------------------------------------------------------------
# Class JSON writer
# ---------------------------------------------------------------------------

def save_classes_json(class_names: list[str], output_path: Path) -> None:
    """
    Persist an index-to-class-name mapping as JSON.

    Example output:
        {
          "0": "Apple___Scab",
          "1": "Tomato___Early_Blight"
        }

    Args:
        class_names: Ordered list of class label strings.
        output_path: Target path for the JSON file.
    """
    output_path.parent.mkdir(parents=True, exist_ok=True)
    mapping = {str(idx): name for idx, name in enumerate(class_names)}
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(mapping, f, indent=2, ensure_ascii=False)
    logger.info("Class mapping saved → %s  (%d classes)", output_path, len(class_names))


# ---------------------------------------------------------------------------
# Main training loop
# ---------------------------------------------------------------------------

def train() -> None:
    """
    Orchestrate the full CropShield training pipeline.

    Steps:
        1.  Set random seed.
        2.  Detect compute device (GPU / CPU).
        3.  Load train and validation DataLoaders.
        4.  Print dataset statistics and class names.
        5.  Initialise EfficientNet-B0 model.
        6.  Define CrossEntropyLoss and AdamW optimiser.
        7.  Train for NUM_EPOCHS epochs with tqdm progress bars.
        8.  After each epoch, print train/val loss and val accuracy.
        9.  On accuracy improvement: save checkpoint + classes.json.
        10. Print best accuracy and total wall-clock training time.

    Raises:
        FileNotFoundError: If dataset directories are missing.
        ValueError:        If dataset directories are empty.
        RuntimeError:      On unrecoverable PyTorch errors.
    """
    print("\n" + "═" * 60)
    print("  🌿 CropShield — Leaf Disease Detection Training")
    print("═" * 60)

    # 1. Seed
    set_seed(SEED)
    logger.info("Seed: %d", SEED)

    # 2. Device
    device = setup_device()

    # 3. Data
    logger.info("Loading datasets …")
    try:
        train_loader = get_train_loader(batch_size=BATCH_SIZE)
        val_loader   = get_validation_loader(batch_size=BATCH_SIZE)
    except (FileNotFoundError, ValueError) as exc:
        logger.error("\n%s\n", exc)
        sys.exit(1)

    class_names = train_loader.dataset.classes  # type: ignore[attr-defined]
    num_classes = len(class_names)

    # 4. Statistics
    print_dataset_statistics(train_loader, val_loader)

    # 5. Model
    model = create_model(num_classes=num_classes).to(device)

    # 6. Loss & optimiser
    criterion = nn.CrossEntropyLoss()
    optimizer = AdamW(model.parameters(), lr=LEARNING_RATE, weight_decay=1e-4)

    logger.info(
        "Training config  |  Epochs: %d  |  LR: %.0e  |  Batch: %d",
        NUM_EPOCHS, LEARNING_RATE, BATCH_SIZE,
    )

    # 7. Training loop
    best_acc      = 0.0
    start_time    = time.time()
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    print("\n" + "─" * 60)
    print("  TRAINING PROGRESS")
    print("─" * 60)

    for epoch in range(NUM_EPOCHS):
        # --- Train ---
        train_loss = train_one_epoch(
            model, train_loader, criterion, optimizer, device, epoch, NUM_EPOCHS
        )

        # --- Validate ---
        val_loss, val_acc = validate_one_epoch(
            model, val_loader, criterion, device, epoch, NUM_EPOCHS
        )

        # 8. Per-epoch report
        improved = val_acc > best_acc
        marker   = " ✅ BEST" if improved else ""
        print(
            f"  Epoch {epoch + 1:>2}/{NUM_EPOCHS}"
            f"  |  Train Loss: {train_loss:.4f}"
            f"  |  Val Loss: {val_loss:.4f}"
            f"  |  Val Acc: {val_acc:.4f} ({val_acc * 100:.2f}%)"
            f"{marker}"
        )

        # 9. Save on improvement
        if improved:
            best_acc = val_acc
            save_checkpoint(
                model=model,
                optimizer=optimizer,
                epoch=epoch,
                accuracy=best_acc,
                checkpoint_path=BEST_MODEL_PATH,
                num_classes=num_classes,
                class_names=class_names,
            )
            save_classes_json(class_names, CLASSES_JSON)

    # 10. Final summary
    elapsed = time.time() - start_time
    print("\n" + "═" * 60)
    print("  TRAINING COMPLETE")
    print("─" * 60)
    print(f"  Best Val Accuracy : {best_acc * 100:.2f}%")
    print(f"  Training Time     : {format_time(elapsed)}")
    print(f"  Best Model saved  : {BEST_MODEL_PATH}")
    print(f"  Class Map saved   : {CLASSES_JSON}")
    print("═" * 60 + "\n")

    # Reload the best checkpoint and report final held-out test performance.
    if BEST_MODEL_PATH.is_file():
        load_checkpoint(model=model, checkpoint_path=BEST_MODEL_PATH, device=device)
        test_loss, test_acc = evaluate_model(
            model=model,
            loader=val_loader,
            criterion=criterion,
            device=device,
        )
        print("\n" + "═" * 60)
        print("  HOLD-OUT TEST RESULT")
        print("─" * 60)
        print(f"  Test Loss     : {test_loss:.4f}")
        print(f"  Test Accuracy : {test_acc * 100:.2f}%")
        print("═" * 60 + "\n")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    train()
