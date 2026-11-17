import * as Blockly from 'blockly';

const DIGITAL_PINS: [string, string][] = Array.from({ length: 12 }, (_, idx) => {
  const pin = String(idx + 2);
  return [`Pin ${pin}`, pin];
});

const PWM_PINS: [string, string][] = [3, 5, 6, 9, 10, 11].map((p) => [
  `Pin ${p} (~PWM)`,
  String(p),
]);

let blocksRegistered = false;

export function registerArduinoBlocks(): void {
  if (blocksRegistered) return;
  blocksRegistered = true;

  Blockly.defineBlocksWithJsonArray([
    {
      type: 'arduino_on_start',
      message0: 'On Start (setup) %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' },
      ],
      colour: '#F59E0B',
      tooltip: 'Runs once when the Arduino powers on or resets.',
      helpUrl: '',
    },
    {
      type: 'arduino_forever',
      message0: 'Forever (loop) %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' },
      ],
      colour: '#F59E0B',
      tooltip: 'Repeats your Arduino instructions forever.',
      helpUrl: '',
    },
    {
      type: 'arduino_led_digital',
      message0: 'Turn LED on %1 %2',
      args0: [
        { type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS },
        {
          type: 'field_dropdown',
          name: 'STATE',
          options: [
            ['HIGH (ON)', 'HIGH'],
            ['LOW (OFF)', 'LOW'],
          ],
        },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#0284C7',
      tooltip: 'Turns a digital pin ON (5V HIGH) or OFF (0V LOW).',
      helpUrl: '',
    },
    {
      type: 'arduino_pwm_write',
      message0: 'Set PWM %1 to %2',
      args0: [
        { type: 'field_dropdown', name: 'PIN', options: PWM_PINS },
        { type: 'input_value', name: 'VALUE', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#0284C7',
      tooltip: 'Sets brightness or speed (0 to 255) on a PWM pin.',
      helpUrl: '',
    },
    {
      type: 'arduino_ultrasonic_read',
      message0: 'Read Ultrasonic Distance (cm)  Trig %1  Echo %2',
      args0: [
        { type: 'field_dropdown', name: 'TRIG', options: DIGITAL_PINS },
        { type: 'field_dropdown', name: 'ECHO', options: DIGITAL_PINS },
      ],
      output: 'Number',
      inputsInline: true,
      colour: '#059669',
      tooltip: 'Measures distance in centimeters using an HC-SR04 ultrasonic sensor.',
      helpUrl: '',
    },
    {
      type: 'arduino_servo_move',
      message0: 'Move Servo on %1 to Angle %2 °',
      args0: [
        { type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS },
        { type: 'input_value', name: 'ANGLE', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#059669',
      tooltip: 'Rotates a servo motor to an angle between 0 and 180 degrees.',
      helpUrl: '',
    },
    {
      type: 'arduino_wait',
      message0: 'Wait %1 seconds',
      args0: [{ type: 'input_value', name: 'SECONDS', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#EA580C',
      tooltip: 'Pauses the program for the given number of seconds.',
      helpUrl: '',
    },
    {
      type: 'arduino_repeat',
      message0: 'Repeat %1 times %2 %3',
      args0: [
        { type: 'input_value', name: 'TIMES', check: 'Number' },
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#EA580C',
      tooltip: 'Repeats the blocks inside a specific number of times.',
      helpUrl: '',
    },
    {
      type: 'arduino_if_else',
      message0: 'If %1 then %2 else %3',
      args0: [
        { type: 'input_value', name: 'CONDITION', check: 'Boolean' },
        { type: 'input_statement', name: 'THEN' },
        { type: 'input_statement', name: 'ELSE' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#EA580C',
      tooltip: 'Runs the first branch if true, otherwise runs the else branch.',
      helpUrl: '',
    },
    {
      type: 'arduino_compare',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'LEFT', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['<', 'LT'],
            ['≤', 'LTE'],
            ['>', 'GT'],
            ['≥', 'GTE'],
            ['=', 'EQ'],
            ['≠', 'NEQ'],
          ],
        },
        { type: 'input_value', name: 'RIGHT', check: 'Number' },
      ],
      output: 'Boolean',
      inputsInline: true,
      colour: '#EA580C',
      tooltip: 'Compares two numbers (great for checking sensor distance).',
      helpUrl: '',
    },
  ]);
}

export const TOOLBOX_CONFIG = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: 'Basics',
      colour: '#F59E0B',
      contents: [
        { kind: 'block', type: 'arduino_on_start' },
        { kind: 'block', type: 'arduino_forever' },
      ],
    },
    {
      kind: 'category',
      name: 'Pins & LEDs',
      colour: '#0284C7',
      contents: [
        {
          kind: 'block',
          type: 'arduino_led_digital',
          fields: { PIN: '13', STATE: 'HIGH' },
        },
        {
          kind: 'block',
          type: 'arduino_pwm_write',
          fields: { PIN: '9' },
          inputs: {
            VALUE: {
              shadow: {
                type: 'math_number',
                fields: { NUM: 128 },
              },
            },
          },
        },
      ],
    },
    {
      kind: 'category',
      name: 'Sensors & Motors',
      colour: '#059669',
      contents: [
        {
          kind: 'block',
          type: 'arduino_ultrasonic_read',
          fields: { TRIG: '9', ECHO: '10' },
        },
        {
          kind: 'block',
          type: 'arduino_servo_move',
          fields: { PIN: '6' },
          inputs: {
            ANGLE: {
              shadow: {
                type: 'math_number',
                fields: { NUM: 90 },
              },
            },
          },
        },
      ],
    },
    {
      kind: 'category',
      name: 'Control',
      colour: '#EA580C',
      contents: [
        {
          kind: 'block',
          type: 'arduino_wait',
          inputs: {
            SECONDS: {
              shadow: {
                type: 'math_number',
                fields: { NUM: 1 },
              },
            },
          },
        },
        {
          kind: 'block',
          type: 'arduino_repeat',
          inputs: {
            TIMES: {
              shadow: {
                type: 'math_number',
                fields: { NUM: 5 },
              },
            },
          },
        },
        {
          kind: 'block',
          type: 'arduino_if_else',
          inputs: {
            CONDITION: {
              block: {
                type: 'arduino_compare',
                fields: { OP: 'LT' },
                inputs: {
                  LEFT: {
                    block: {
                      type: 'arduino_ultrasonic_read',
                      fields: { TRIG: '9', ECHO: '10' },
                    },
                  },
                  RIGHT: {
                    shadow: {
                      type: 'math_number',
                      fields: { NUM: 20 },
                    },
                  },
                },
              },
            },
          },
        },
        {
          kind: 'block',
          type: 'arduino_compare',
          fields: { OP: 'LT' },
          inputs: {
            RIGHT: {
              shadow: {
                type: 'math_number',
                fields: { NUM: 20 },
              },
            },
          },
        },
        {
          kind: 'block',
          type: 'math_number',
          fields: { NUM: 10 },
        },
      ],
    },
  ],
};
