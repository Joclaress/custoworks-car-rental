import { z } from 'zod';
import { RequirementAppliesTo } from '@prisma/client';

export const reviewRequirementSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'REQUEST_REUPLOAD']),
  reason: z.string().trim().max(500).optional().nullable(),
});

const requirementTypeBase = {
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  appliesTo: z.nativeEnum(RequirementAppliesTo),
  isRequired: z.boolean(),
  options: z.array(z.string().trim()),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int(),
};

export const requirementTypeSchema = z.object({
  ...requirementTypeBase,
  isRequired: requirementTypeBase.isRequired.default(true),
  options: requirementTypeBase.options.default([]),
  isActive: requirementTypeBase.isActive.default(true),
  sortOrder: requirementTypeBase.sortOrder.default(0),
});

export const updateRequirementTypeSchema = z.object(requirementTypeBase).partial();

