import { ARDUINO_BOARDS } from './arduinoBoards';
import { PI_AND_MCU_BOARDS } from './piAndMcu';
import { SENSORS_ACTUATORS_PASSIVES } from './sensorsActuatorsPassives';
import type { ComponentFamilyId, ElectronicsComponent } from './types';

export * from './types';

export const ELECTRONICS_COMPONENTS: ElectronicsComponent[] = [
  ...ARDUINO_BOARDS,
  ...PI_AND_MCU_BOARDS,
  ...SENSORS_ACTUATORS_PASSIVES,
];

export function getComponentById(id: string): ElectronicsComponent | undefined {
  return ELECTRONICS_COMPONENTS.find((c) => c.id === id);
}

export function getComponentsByFamily(family: ComponentFamilyId): ElectronicsComponent[] {
  return ELECTRONICS_COMPONENTS.filter((c) => c.family === family);
}
