import type { CameraRepository } from "./repository";

export class CameraUseCase {
  constructor(readonly repo: CameraRepository) {}
}
