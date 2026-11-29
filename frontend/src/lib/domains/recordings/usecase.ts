import type { RecordingRepository } from "./repository";

export class RecordingUseCase {
  constructor(readonly repo: RecordingRepository) {}
}
