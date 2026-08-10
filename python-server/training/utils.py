"""
training/utils.py
=================
Utility functions for the CropShield training pipeline.

Provides:
    - set_seed()          : Reproducibility seeding
    - calculate_accuracy(): Accuracy from raw logits
    - save_checkpoint()   : Persist model weights and metadata
    - load_checkpoint()   : Restore model from a saved checkpoint
    - format_time()       : Human-readable elapsed time
"""

import os
import random
import time
import logging
from pathlib import Path
from typing import Optional

import numpy as np
import torch
import torch.nn as nn

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Reproducibility
# ---------------------------------------------------------------------------

def set_seed(seed: int = 42) -> None:
    """
    Set random seeds across Python, NumPy, and PyTorch for reproducibility.

    Args:
        seed: Integer seed value. Defaults to 42.
    """
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    # Deterministic mode (may slightly reduce performance)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    logger.debug("Random seed set to %d.", seed)


# ---------------------------------------------------------------------------
# Accuracy
# ---------------------------------------------------------------------------

def calculate_accuracy(outputs: torch.Tensor, targets: torch.Tensor) -> float:
    """
    Compute top-1 classification accuracy from raw model logits.

    Args:
        outputs: Raw logits tensor of shape (N, num_classes).
        targets: Ground-truth class indices tensor of shape (N,).

    Returns:
        Accuracy as a float in [0.0, 1.0].
    """
    with torch.no_grad():
        _, predicted = torch.max(outputs, dim=1)
        correct = (predicted == targets).sum().item()
        total = targets.size(0)
    return correct / total if total > 0 else 0.0


# ---------------------------------------------------------------------------
# Checkpointing
# ---------------------------------------------------------------------------

def save_checkpoint(
    model: nn.Module,
    optimizer: torch.optim.Optimizer,
    epoch: int,
    accuracy: float,
    checkpoint_path: str | os.PathLike,
    num_classes: int,
    class_names: list[str],
) -> None:
    """
    Save model weights, optimizer state, and metadata to disk.

    Args:
        model:           The trained PyTorch model.
        optimizer:       The optimizer whose state should be saved.
        epoch:           Current epoch number (0-indexed internally).
        accuracy:        Best validation accuracy at the time of saving.
        checkpoint_path: Filesystem path where the checkpoint will be written.
        num_classes:     Number of output classes the model was trained on.
        class_names:     Ordered list of human-readable class label strings.

    Raises:
        OSError: If the checkpoint directory cannot be created.
    """
    checkpoint_path = Path(checkpoint_path)
    checkpoint_path.parent.mkdir(parents=True, exist_ok=True)

    checkpoint = {
        "epoch": epoch,
        "accuracy": accuracy,
        "num_classes": num_classes,
        "class_names": class_names,
        "model_state_dict": model.state_dict(),
        "optimizer_state_dict": optimizer.state_dict(),
    }

    torch.save(checkpoint, checkpoint_path)
    logger.info(
        "Checkpoint saved → %s  (epoch %d, acc=%.4f)",
        checkpoint_path,
        epoch,
        accuracy,
    )


def load_checkpoint(
    model: nn.Module,
    checkpoint_path: str | os.PathLike,
    optimizer: Optional[torch.optim.Optimizer] = None,
    device: Optional[torch.device] = None,
) -> dict:
    """
    Load a saved checkpoint into *model* and optionally *optimizer*.

    Args:
        model:           The PyTorch model instance to load weights into.
        checkpoint_path: Path to the ``.pth`` checkpoint file.
        optimizer:       If provided, the optimizer state is also restored.
        device:          Device to map tensors to. Defaults to CPU.

    Returns:
        The full checkpoint dictionary (contains epoch, accuracy, class_names, etc.).

    Raises:
        FileNotFoundError: If the checkpoint file does not exist.
    """
    checkpoint_path = Path(checkpoint_path)
    if not checkpoint_path.is_file():
        raise FileNotFoundError(
            f"Checkpoint not found at '{checkpoint_path}'. "
            "Please train the model first."
        )

    device = device or torch.device("cpu")
    checkpoint = torch.load(checkpoint_path, map_location=device, weights_only=False)

    model.load_state_dict(checkpoint["model_state_dict"])

    if optimizer is not None and "optimizer_state_dict" in checkpoint:
        optimizer.load_state_dict(checkpoint["optimizer_state_dict"])

    logger.info(
        "Checkpoint loaded ← %s  (epoch %d, acc=%.4f)",
        checkpoint_path,
        checkpoint.get("epoch", -1),
        checkpoint.get("accuracy", 0.0),
    )
    return checkpoint


# ---------------------------------------------------------------------------
# Timing
# ---------------------------------------------------------------------------

def format_time(seconds: float) -> str:
    """
    Convert a duration in seconds into a human-readable string.

    Examples:
        >>> format_time(75)
        '1m 15s'
        >>> format_time(3661)
        '1h 1m 1s'

    Args:
        seconds: Elapsed time in seconds.

    Returns:
        Formatted string such as ``'2h 34m 10s'``.
    """
    seconds = int(seconds)
    hours, remainder = divmod(seconds, 3600)
    minutes, secs = divmod(remainder, 60)

    parts: list[str] = []
    if hours:
        parts.append(f"{hours}h")
    if minutes:
        parts.append(f"{minutes}m")
    parts.append(f"{secs}s")
    return " ".join(parts)
