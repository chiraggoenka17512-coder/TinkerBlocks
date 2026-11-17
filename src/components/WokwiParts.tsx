import '@wokwi/elements';
import { useEffect, useRef } from 'react';
import type {
  ArduinoUnoElement,
  BuzzerElement,
  LEDElement,
  PotentiometerElement,
  PushbuttonElement,
  RGBLedElement,
  ServoElement,
} from '@wokwi/elements';

interface UnoProps {
  ledPower: boolean;
  led13: boolean;
  ledTX: boolean;
  ledRX?: boolean;
  onResetClick?: () => void;
  className?: string;
}

export function WokwiArduinoUno({
  ledPower,
  led13,
  ledTX,
  ledRX = false,
  onResetClick,
  className,
}: UnoProps) {
  const ref = useRef<ArduinoUnoElement | null>(null);
  const onResetRef = useRef(onResetClick);
  onResetRef.current = onResetClick;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.ledPower = ledPower;
    el.led13 = led13;
    el.ledTX = ledTX;
    el.ledRX = ledRX;
  }, [ledPower, led13, ledTX, ledRX]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleReset = () => {
      onResetRef.current?.();
    };
    el.addEventListener('button-press', handleReset);
    return () => el.removeEventListener('button-press', handleReset);
  }, []);

  return <wokwi-arduino-uno ref={ref} className={className} />;
}

interface LedProps {
  color?: string;
  value: boolean;
  brightness?: number;
  label?: string;
  flip?: boolean;
  className?: string;
}

export function WokwiLed({
  color = 'red',
  value,
  brightness = 1,
  label = '',
  flip = false,
  className,
}: LedProps) {
  const ref = useRef<LEDElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.color = color;
    el.value = value;
    el.brightness = brightness;
    el.label = label;
    el.flip = flip;
  }, [color, value, brightness, label, flip]);

  return <wokwi-led ref={ref} className={className} />;
}

interface PushbuttonProps {
  color?: string;
  pressed: boolean;
  label?: string;
  onChange: (pressed: boolean) => void;
  className?: string;
}

function setSticky(el: PushbuttonElement, value: boolean) {
  Reflect.set(el, 'sticky', value);
}

export function WokwiPushbutton({
  color = '#EF4444',
  pressed,
  label = '',
  onChange,
  className,
}: PushbuttonProps) {
  const ref = useRef<PushbuttonElement | null>(null);
  const pressStartRef = useRef<number>(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.color = color;
    el.label = label;
    el.pressed = pressed;
    setSticky(el, pressed);
  }, [color, label, pressed]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleDown = () => {
      pressStartRef.current = performance.now();
      onChangeRef.current(true);
    };

    const handleUp = () => {
      const start = pressStartRef.current;
      pressStartRef.current = 0;

      // Second click while already latched ON -> release
      if (start === 0) {
        setSticky(el, false);
        el.pressed = false;
        onChangeRef.current(false);
        return;
      }

      const heldMs = performance.now() - start;
      if (heldMs < 320) {
        // Quick click -> latch ON until next click
        setSticky(el, true);
        el.pressed = true;
        onChangeRef.current(true);
      } else {
        // Press & hold -> release on mouseup
        setSticky(el, false);
        el.pressed = false;
        onChangeRef.current(false);
      }
    };

    el.addEventListener('button-press', handleDown);
    el.addEventListener('button-release', handleUp);
    return () => {
      el.removeEventListener('button-press', handleDown);
      el.removeEventListener('button-release', handleUp);
    };
  }, []);

  return <wokwi-pushbutton ref={ref} className={className} />;
}

interface PotentiometerProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  className?: string;
}

export function WokwiPotentiometer({
  value,
  min = 0,
  max = 1023,
  onChange,
  className,
}: PotentiometerProps) {
  const ref = useRef<PotentiometerElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.min = min;
    el.max = max;
    if (Math.round(el.value) !== Math.round(value)) {
      el.value = value;
    }
  }, [min, max, value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleInput = () => {
      onChangeRef.current(Math.round(el.value));
    };
    el.addEventListener('input', handleInput);
    return () => el.removeEventListener('input', handleInput);
  }, []);

  return <wokwi-potentiometer ref={ref} className={className} />;
}

interface ServoProps {
  angle: number;
  horn?: 'single' | 'double' | 'cross';
  hornColor?: string;
  className?: string;
}

export function WokwiServo({
  angle,
  horn = 'single',
  hornColor = '#F8FAFC',
  className,
}: ServoProps) {
  const ref = useRef<ServoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.angle = angle;
    el.horn = horn;
    el.hornColor = hornColor;
  }, [angle, horn, hornColor]);

  return <wokwi-servo ref={ref} className={className} />;
}

interface BuzzerProps {
  hasSignal: boolean;
  onClick?: () => void;
  className?: string;
}

export function WokwiBuzzer({ hasSignal, onClick, className }: BuzzerProps) {
  const ref = useRef<BuzzerElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.hasSignal = hasSignal;
  }, [hasSignal]);

  return <wokwi-buzzer ref={ref} onClick={onClick} className={className} />;
}

interface RgbLedProps {
  r: number;
  g: number;
  b: number;
  className?: string;
}

export function WokwiRgbLed({ r, g, b, className }: RgbLedProps) {
  const ref = useRef<RGBLedElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.ledRed = Math.max(0, Math.min(1, r / 255));
    el.ledGreen = Math.max(0, Math.min(1, g / 255));
    el.ledBlue = Math.max(0, Math.min(1, b / 255));
  }, [r, g, b]);

  return <wokwi-rgb-led ref={ref} className={className} />;
}

export function WokwiHcSr04({ className }: { className?: string }) {
  return <wokwi-hc-sr04 className={className} />;
}
