import { z } from "zod";
import { PROFILE_DISPLAY_NAME_MAX_LENGTH } from "@/domain/records/domain-records";

export const signupDisplayNameSchema = z
  .string({ error: "Enter your display name." })
  .trim()
  .min(1, "Enter your display name.")
  .max(PROFILE_DISPLAY_NAME_MAX_LENGTH, "Display name must be 20 characters or fewer.");
