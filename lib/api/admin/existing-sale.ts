import type { ExistingSaleResponse, ExistingSaleRow } from '../grade-model';
import { notImplemented } from '../../not-implemented';

export const AdminExistingSaleService = {
  /** 저장하지 않는다. 한 번에 1,000줄까지. */
  preview: (rows: ExistingSaleRow[]): Promise<ExistingSaleResponse> => notImplemented(rows),
  create: (rows: ExistingSaleRow[]): Promise<ExistingSaleResponse> => notImplemented(rows),
};
