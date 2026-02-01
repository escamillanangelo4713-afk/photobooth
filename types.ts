
export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  timestamp: number;
}

export enum BoothState {
  IDLE = 'IDLE',
  COUNTDOWN = 'COUNTDOWN',
  CAPTURING = 'CAPTURING',
  REVIEW = 'REVIEW',
  UPLOADING = 'UPLOADING'
}

export interface CameraDevice {
  deviceId: string;
  label: string;
}
