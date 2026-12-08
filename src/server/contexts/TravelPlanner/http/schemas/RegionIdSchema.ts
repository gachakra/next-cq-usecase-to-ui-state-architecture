import { z } from 'zod'

import { StoredRegionId } from '../../persistence/StoredRegionId'

/**
 * Server の入出力に共通する広域エリアのコード。Spot の UUID は受理しない。
 */
export const RegionIdSchema = z.enum(StoredRegionId)
