"""
training/model.py
=================
Model factory for CropShield leaf disease classification.

Architecture: EfficientNet-B0 (pretrained on ImageNet-1K)
    - All backbone layers are kept and fine-tuned.
    - The final classifier head is replaced to match the number of
      disease classes found in the PlantDoc dataset.

Usage:
    from training.model import create_model

    model = create_model(num_classes=27)
"""

import logging

import torch
import torch.nn as nn
from torchvision import models
from torchvision.models import EfficientNet_B0_Weights

logger = logging.getLogger(__name__)


def create_model(num_classes: int) -> nn.Module:
    """
    Build an EfficientNet-B0 model pre-trained on ImageNet.

    The original ``classifier`` head (1000-class output) is replaced with a
    new two-layer head:
        Dropout(0.3) → Linear(in_features, num_classes)

    All backbone weights are kept trainable so the entire network is
    fine-tuned end-to-end on the PlantDoc dataset.

    Args:
        num_classes: Number of plant disease classes to predict.
                     This is detected automatically from the dataset.

    Returns:
        A fully constructed ``nn.Module`` ready for training.

    Raises:
        ValueError: If ``num_classes`` is less than 2.
    """
    if num_classes < 2:
        raise ValueError(
            f"num_classes must be at least 2, got {num_classes}. "
            "Check that your dataset has multiple class folders."
        )

    logger.info("Loading EfficientNet-B0 with ImageNet pretrained weights …")
    model = models.efficientnet_b0(weights=EfficientNet_B0_Weights.IMAGENET1K_V1)

    # The EfficientNet-B0 classifier is: Sequential(Dropout, Linear)
    in_features: int = model.classifier[1].in_features
    logger.info(
        "Replacing classifier head: %d → %d classes", in_features, num_classes
    )

    model.classifier = nn.Sequential(
        nn.Dropout(p=0.3, inplace=True),
        nn.Linear(in_features, num_classes),
    )

    total_params = sum(p.numel() for p in model.parameters())
    trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    logger.info(
        "Model ready  |  Total params: %s  |  Trainable: %s",
        f"{total_params:,}",
        f"{trainable_params:,}",
    )

    return model
