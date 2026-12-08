import { z } from 'zod'

import { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'

/**
 * 作成 / 置換 / 読み取りに共通する行き先の DTO field。既知のエリアを選択順に保持する。
 */
export const DestinationRegionIdsSchema = z.array(z.custom<RegionId>(RegionId.isValid, 'Expected a known region ID.'))
    .min(1)
    .max(RegionId.all.length)
    .refine(ids => new Set(ids).size === ids.length, 'Duplicate destination regions are not allowed.')
