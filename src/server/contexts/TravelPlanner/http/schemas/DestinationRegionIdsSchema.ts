import { z } from 'zod'

import { StoredRegionId } from '../../persistence/StoredRegionId'
import { RegionIdSchema } from './RegionIdSchema'

/**
 * 行き先は既知の広域エリアを1件以上選ぶ。選択順を保ち、同じ Region の再登録を拒否する。
 */
export const DestinationRegionIdsSchema = z.array(RegionIdSchema)
    .min(1)
    .max(Object.keys(StoredRegionId).length)
    .refine(ids => new Set(ids).size === ids.length, 'Duplicate destination regions are not allowed.')
