import express from "express";
import {
  createOrUpdateFieldProfile,
  deleteFieldProfile,
  getAllFieldProfiles,
  getFieldProfile,
} from "../controllers/fieldProfileController.js";

const router = express.Router();

router.get("/", getFieldProfile);
router.post("/", createOrUpdateFieldProfile);
router.delete("/", deleteFieldProfile);
router.get("/all", getAllFieldProfiles);

export default router;
