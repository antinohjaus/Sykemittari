import { useCallback, useEffect, useRef, useState } from 'react';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface BluetoothHRState {
  isSupported: boolean;
  status: ConnectionStatus;
  bpm: number | null;
  deviceName: string | null;
  contactDetected: boolean | null;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  clearError: () => void;
}

interface BluetoothCharacteristicLike extends EventTarget {
  value?: DataView;
  startNotifications: () => Promise<BluetoothCharacteristicLike>;
  stopNotifications: () => Promise<BluetoothCharacteristicLike>;
}

interface BluetoothServiceLike {
  getCharacteristic: (uuid: string) => Promise<BluetoothCharacteristicLike>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  connect: () => Promise<BluetoothGattServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BluetoothServiceLike>;
}

interface BluetoothDeviceLike extends EventTarget {
  name?: string;
  gatt?: BluetoothGattServerLike;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      filters?: Array<{ services: string[] }>;
      optionalServices?: string[];
    }) => Promise<BluetoothDeviceLike>;
  };
}

function parseHeartRate(value: DataView): { bpm: number; contactDetected: boolean | null } {
  const flags = value.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const bpm = is16Bit ? value.getUint16(1, true) : value.getUint8(1);

  const contactBits = (flags >> 1) & 0x03;
  let contactDetected: boolean | null = null;
  if (contactBits === 2) {
    contactDetected = false;
  } else if (contactBits === 3) {
    contactDetected = true;
  }

  return { bpm, contactDetected };
}

export function useBluetoothHR(): BluetoothHRState {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as NavigatorWithBluetooth).bluetooth?.requestDevice === 'function';

  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [bpm, setBpm] = useState<number | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [contactDetected, setContactDetected] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const deviceRef = useRef<BluetoothDeviceLike | null>(null);
  const charRef = useRef<BluetoothCharacteristicLike | null>(null);

  const handleCharacteristicValueChanged = useCallback((event: Event) => {
    const target = event.target as BluetoothCharacteristicLike | null;
    const value = target?.value;
    if (!value) return;
    const parsed = parseHeartRate(value);
    if (parsed.bpm > 0 && parsed.bpm < 260) {
      setBpm(parsed.bpm);
    }
    setContactDetected(parsed.contactDetected);
  }, []);

  const cleanupListeners = useCallback(() => {
    if (charRef.current) {
      charRef.current.removeEventListener(
        'characteristicvaluechanged',
        handleCharacteristicValueChanged
      );
      charRef.current = null;
    }
  }, [handleCharacteristicValueChanged]);

  const handleDisconnected = useCallback(() => {
    cleanupListeners();
    setStatus('disconnected');
    setBpm(null);
    setContactDetected(null);
  }, [cleanupListeners]);

  const disconnect = useCallback(() => {
    const device = deviceRef.current;
    cleanupListeners();
    if (device) {
      device.removeEventListener('gattserverdisconnected', handleDisconnected);
      if (device.gatt?.connected) {
        device.gatt.disconnect();
      }
    }
    deviceRef.current = null;
    setStatus('disconnected');
    setBpm(null);
    setDeviceName(null);
    setContactDetected(null);
  }, [cleanupListeners, handleDisconnected]);

  const connect = useCallback(async () => {
    const bt = (navigator as NavigatorWithBluetooth).bluetooth;
    if (!bt) {
      setError(
        'Web Bluetooth ei ole käytettävissä tässä selaimessa. Käytä Android- tai työpöytä-Chromea / Edgeä (iOS:llä Bluefy-selainta).'
      );
      return;
    }

    setError(null);
    setStatus('connecting');

    try {
      const device = await bt.requestDevice({
        filters: [{ services: ['heart_rate'] }],
      });

      deviceRef.current = device;
      setDeviceName(device.name || 'Sykeanturi');

      device.addEventListener('gattserverdisconnected', handleDisconnected);

      if (!device.gatt) {
        throw new Error('GATT-palvelin ei ole saatavilla.');
      }

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService('heart_rate');
      const characteristic = await service.getCharacteristic('heart_rate_measurement');

      charRef.current = characteristic;
      characteristic.addEventListener(
        'characteristicvaluechanged',
        handleCharacteristicValueChanged
      );
      await characteristic.startNotifications();

      setStatus('connected');
    } catch (err) {
      cleanupListeners();
      setStatus('disconnected');
      if (err instanceof Error) {
        if (err.name === 'NotFoundError') {
          // User cancelled picker — don't treat as an alarming error
          setError(null);
          return;
        }
        if (err.name === 'SecurityError') {
          setError('Bluetooth vaatii suojatun HTTPS-yhteyden ja käyttäjän luvan.');
          return;
        }
        setError(`Yhteysvirhe: ${err.message}`);
      } else {
        setError('Sykeanturiin yhdistäminen epäonnistui.');
      }
    }
  }, [cleanupListeners, handleCharacteristicValueChanged, handleDisconnected]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isSupported,
    status,
    bpm,
    deviceName,
    contactDetected,
    error,
    connect,
    disconnect,
    clearError: () => setError(null),
  };
}
