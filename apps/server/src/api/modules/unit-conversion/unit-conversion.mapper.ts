import type { UnitConversionDto } from "@avuny/contracts"
import type { UnitConversionRecord } from "./unit-conversion.repository.js"
import { toUnitDto } from "../unit-collection/unit-collection.mapper.js"
import { normalizeDecimal } from "./unit-conversion.rules.js"

export function toConversionDto(record: UnitConversionRecord): UnitConversionDto {
  const { conversion, fromUnit, toUnit } = record
  return {
    id: conversion.id,
    orgId: conversion.orgId,
    fromUnit: toUnitDto(fromUnit),
    toUnit: toUnitDto(toUnit),
    factor: normalizeDecimal(conversion.factor),
    isActive: conversion.isActive,
    createdAt: conversion.createdAt.toISOString(),
    updatedAt: conversion.updatedAt.toISOString(),
  }
}
