declare global {
  namespace App {
    interface Error {
      message: string;
      /** Client-only reference to the current server-rendered listing, never serialized. */
      vehicleDocument?: HTMLElement;
      unavailableVehicle?: import('$lib/unavailableVehicle').UnavailableVehicle;
    }
  }
}
export {};
