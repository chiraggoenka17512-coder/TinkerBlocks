import * as Blockly from 'blockly';

const DIGITAL_PINS: [string, string][] = Array.from({ length: 12 }, (_, idx) => {
  const pin = String(idx + 2);
  return [`Pin ${pin}`, pin];
});

const PWM_PINS: [string, string][] = [3, 5, 6, 9, 10, 11].map((p) => [
  `Pin ${p} (~PWM)`,
  String(p),
]);

const ANALOG_PINS: [string, string][] = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map((p) => [
  p,
  p,
]);

const MUSICAL_NOTES: [string, string][] = [
  ['C4 (262 Hz)', '262'],
  ['D4 (294 Hz)', '294'],
  ['E4 (330 Hz)', '330'],
  ['F4 (349 Hz)', '349'],
  ['G4 (392 Hz)', '392'],
  ['A4 (440 Hz)', '440'],
  ['B4 (494 Hz)', '494'],
];

const RGB_COLORS: [string, string][] = [
  ['Red (#FF0000)', '#FF0000'],
  ['Green (#00FF00)', '#00FF00'],
  ['Blue (#0066FF)', '#0066FF'],
  ['Yellow (#FFD000)', '#FFD000'],
  ['Cyan (#00E5FF)', '#00E5FF'],
  ['Magenta (#D946EF)', '#D946EF'],
  ['Orange (#FF6B00)', '#FF6B00'],
  ['White (#FFFFFF)', '#FFFFFF'],
  ['Off (#000000)', '#000000'],
];

let blocksRegistered = false;

export function registerArduinoBlocks(): void {
  if (blocksRegistered) return;
  blocksRegistered = true;

  Blockly.defineBlocksWithJsonArray([
    // 1. Basics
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

    // 2. Pins & LEDs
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

    // 3. Inputs & Sensors
    {
      type: 'arduino_button_pressed',
      message0: 'Read Pushbutton on %1 Pressed?',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS }],
      output: 'Boolean',
      inputsInline: true,
      colour: '#059669',
      tooltip: 'Returns true when a pushbutton connected to the pin is pressed.',
      helpUrl: '',
    },
    {
      type: 'arduino_analog_read',
      message0: 'Read Analog Pin %1 (0–1023)',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: ANALOG_PINS }],
      output: 'Number',
      inputsInline: true,
      colour: '#059669',
      tooltip: 'Reads analog voltage (0 to 1023) from pins A0–A5.',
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

    // 4. Sound & Buzzer
    {
      type: 'arduino_buzzer_note',
      message0: 'Play Musical Note %1 on %2 for %3 sec',
      args0: [
        { type: 'field_dropdown', name: 'NOTE', options: MUSICAL_NOTES },
        { type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS },
        { type: 'input_value', name: 'DURATION', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#8B5CF6',
      tooltip: 'Plays a musical note (C4–B4) on a piezo buzzer for the chosen duration.',
      helpUrl: '',
    },
    {
      type: 'arduino_buzzer_tone_continuous',
      message0: 'Play Tone %1 Hz on %2',
      args0: [
        { type: 'input_value', name: 'FREQ', check: 'Number' },
        { type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#8B5CF6',
      tooltip: 'Starts playing a continuous frequency tone (Hz) on the pin.',
      helpUrl: '',
    },
    {
      type: 'arduino_buzzer_tone',
      message0: 'Play Buzzer on %1 at %2 Hz for %3 s',
      args0: [
        { type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS },
        { type: 'input_value', name: 'FREQ', check: 'Number' },
        { type: 'input_value', name: 'DURATION', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#8B5CF6',
      tooltip: 'Plays a tone on a piezo buzzer for a duration.',
      helpUrl: '',
    },
    {
      type: 'arduino_buzzer_stop',
      message0: 'Stop Tone on %1',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL_PINS }],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#8B5CF6',
      tooltip: 'Stops any tone currently playing on the pin (noTone).',
      helpUrl: '',
    },

    // 5. Motors & RGB
    {
      type: 'arduino_rgb_led',
      message0: 'Set RGB LED  R %1  G %2  B %3  to %4',
      args0: [
        { type: 'field_dropdown', name: 'R_PIN', options: PWM_PINS },
        { type: 'field_dropdown', name: 'G_PIN', options: PWM_PINS },
        { type: 'field_dropdown', name: 'B_PIN', options: PWM_PINS },
        { type: 'field_dropdown', name: 'COLOR', options: RGB_COLORS },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#EC4899',
      tooltip: 'Lights an RGB LED connected to three PWM pins in the chosen color.',
      helpUrl: '',
    },
    {
      type: 'arduino_dc_motor',
      message0: 'Set DC Motor  Dir %1  PWM %2  %3  Speed %4',
      args0: [
        { type: 'field_dropdown', name: 'DIR_PIN', options: DIGITAL_PINS },
        { type: 'field_dropdown', name: 'PWM_PIN', options: PWM_PINS },
        {
          type: 'field_dropdown',
          name: 'DIRECTION',
          options: [
            ['Forward', 'FORWARD'],
            ['Backward', 'BACKWARD'],
          ],
        },
        { type: 'input_value', name: 'SPEED', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#EC4899',
      tooltip: 'Drives a DC motor Forward or Backward at speed 0–255.',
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
      colour: '#EC4899',
      tooltip: 'Rotates a servo motor to an angle between 0 and 180 degrees.',
      helpUrl: '',
    },

    // 6. Control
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

    // 7. Logic & Math
    {
      type: 'arduino_compare',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'LEFT', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['=', 'EQ'],
            ['≠', 'NEQ'],
            ['<', 'LT'],
            ['>', 'GT'],
            ['≤', 'LTE'],
            ['≥', 'GTE'],
          ],
        },
        { type: 'input_value', name: 'RIGHT', check: 'Number' },
      ],
      output: 'Boolean',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Compares two numbers (=, ≠, <, >, ≤, ≥).',
      helpUrl: '',
    },
    {
      type: 'arduino_logic_op',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'LEFT', check: 'Boolean' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['AND', 'AND'],
            ['OR', 'OR'],
          ],
        },
        { type: 'input_value', name: 'RIGHT', check: 'Boolean' },
      ],
      output: 'Boolean',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Combines two true/false conditions with AND or OR.',
      helpUrl: '',
    },
    {
      type: 'arduino_logic_not',
      message0: 'NOT %1',
      args0: [{ type: 'input_value', name: 'OPERAND', check: 'Boolean' }],
      output: 'Boolean',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Flips true to false, or false to true.',
      helpUrl: '',
    },
    {
      type: 'arduino_math_op',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'LEFT', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['+', 'ADD'],
            ['-', 'SUB'],
            ['×', 'MUL'],
            ['÷', 'DIV'],
          ],
        },
        { type: 'input_value', name: 'RIGHT', check: 'Number' },
      ],
      output: 'Number',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Adds, subtracts, multiplies, or divides two numbers.',
      helpUrl: '',
    },
    {
      type: 'arduino_map_range',
      message0: 'Map %1 from %2–%3 to %4–%5',
      args0: [
        { type: 'input_value', name: 'VALUE', check: 'Number' },
        { type: 'field_number', name: 'FROM_LOW', value: 0 },
        { type: 'field_number', name: 'FROM_HIGH', value: 1023 },
        { type: 'field_number', name: 'TO_LOW', value: 0 },
        { type: 'field_number', name: 'TO_HIGH', value: 180 },
      ],
      output: 'Number',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Scales a number from one range (like 0–1023) to another (like 0–180).',
      helpUrl: '',
    },
    {
      type: 'arduino_map_analog',
      message0: 'Map %1 (0–1023) to 0–%2',
      args0: [
        { type: 'input_value', name: 'VALUE', check: 'Number' },
        { type: 'field_number', name: 'MAX_OUT', value: 180, min: 1, max: 1023 },
      ],
      output: 'Number',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Scales a 0–1023 analog reading to 0–180 or 0–255.',
      helpUrl: '',
    },
    {
      type: 'arduino_random',
      message0: 'Random %1 to %2',
      args0: [
        { type: 'input_value', name: 'MIN', check: 'Number' },
        { type: 'input_value', name: 'MAX', check: 'Number' },
      ],
      output: 'Number',
      inputsInline: true,
      colour: '#0D9488',
      tooltip: 'Picks a random whole number between min and max.',
      helpUrl: '',
    },

    // 8. Variables & Serial
    {
      type: 'arduino_var_set',
      message0: 'Set %1 to %2',
      args0: [
        { type: 'field_input', name: 'VAR', text: 'counter' },
        { type: 'input_value', name: 'VALUE', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#E11D48',
      tooltip: 'Stores a number in a custom variable.',
      helpUrl: '',
    },
    {
      type: 'arduino_var_change',
      message0: 'Change %1 by %2',
      args0: [
        { type: 'field_input', name: 'VAR', text: 'counter' },
        { type: 'input_value', name: 'DELTA', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#E11D48',
      tooltip: 'Adds or subtracts a number from a custom variable.',
      helpUrl: '',
    },
    {
      type: 'arduino_var_get',
      message0: 'Get %1',
      args0: [{ type: 'field_input', name: 'VAR', text: 'counter' }],
      output: 'Number',
      inputsInline: true,
      colour: '#E11D48',
      tooltip: 'Reads the current value stored in a custom variable.',
      helpUrl: '',
    },
    {
      type: 'arduino_serial_print',
      message0: 'Serial Print Line %1 : %2',
      args0: [
        { type: 'field_input', name: 'LABEL', text: 'Value' },
        { type: 'input_value', name: 'VALUE', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour: '#E11D48',
      tooltip: 'Prints a value to the Serial Monitor (Serial.println).',
      helpUrl: '',
    },
  ]);
}

export type ToolboxCategoryId =
  | 'basics'
  | 'pins'
  | 'inputs'
  | 'sound'
  | 'motors'
  | 'control'
  | 'logic'
  | 'variables';

export interface ToolboxBlockItem {
  categoryId: ToolboxCategoryId;
  title: string;
  keywords: string[];
  blockJson: Record<string, unknown>;
}

export interface ToolboxCategoryMeta {
  id: ToolboxCategoryId;
  name: string;
  colour: string;
  softBg: string;
  borderHex: string;
}

export const TOOLBOX_CATEGORIES: ToolboxCategoryMeta[] = [
  {
    id: 'basics',
    name: 'Basics',
    colour: '#D97706',
    softBg: '#FEF3C7',
    borderHex: '#F59E0B',
  },
  {
    id: 'pins',
    name: 'Pins & LEDs',
    colour: '#0284C7',
    softBg: '#E0F2FE',
    borderHex: '#38BDF8',
  },
  {
    id: 'inputs',
    name: 'Inputs & Sensors',
    colour: '#059669',
    softBg: '#D1FAE5',
    borderHex: '#10B981',
  },
  {
    id: 'sound',
    name: 'Sound & Buzzer',
    colour: '#7C3AED',
    softBg: '#EDE9FE',
    borderHex: '#8B5CF6',
  },
  {
    id: 'motors',
    name: 'Motors & RGB',
    colour: '#DB2777',
    softBg: '#FCE7F3',
    borderHex: '#EC4899',
  },
  {
    id: 'control',
    name: 'Control',
    colour: '#EA580C',
    softBg: '#FFEDD5',
    borderHex: '#F97316',
  },
  {
    id: 'logic',
    name: 'Logic & Math',
    colour: '#0D9488',
    softBg: '#CCFBF1',
    borderHex: '#14B8A6',
  },
  {
    id: 'variables',
    name: 'Variables & Serial',
    colour: '#E11D48',
    softBg: '#FFE4E6',
    borderHex: '#F43F5E',
  },
];

export const TOOLBOX_BLOCKS: ToolboxBlockItem[] = [
  // Basics
  {
    categoryId: 'basics',
    title: 'On Start (setup)',
    keywords: ['start', 'setup', 'begin', 'init', 'boot', 'basics'],
    blockJson: { kind: 'block', type: 'arduino_on_start' },
  },
  {
    categoryId: 'basics',
    title: 'Forever (loop)',
    keywords: ['forever', 'loop', 'always', 'basics'],
    blockJson: { kind: 'block', type: 'arduino_forever' },
  },

  // Pins & LEDs
  {
    categoryId: 'pins',
    title: 'Turn LED on Pin',
    keywords: ['led', 'light', 'digital', 'pin', 'high', 'low', 'blink'],
    blockJson: {
      kind: 'block',
      type: 'arduino_led_digital',
      fields: { PIN: '13', STATE: 'HIGH' },
    },
  },
  {
    categoryId: 'pins',
    title: 'Set PWM Pin',
    keywords: ['pwm', 'dim', 'brightness', 'fade', 'analogwrite', 'led'],
    blockJson: {
      kind: 'block',
      type: 'arduino_pwm_write',
      fields: { PIN: '9' },
      inputs: {
        VALUE: {
          shadow: { type: 'math_number', fields: { NUM: 128 } },
        },
      },
    },
  },

  // Inputs & Sensors
  {
    categoryId: 'inputs',
    title: 'Read Pushbutton on Pin',
    keywords: ['button', 'pushbutton', 'switch', 'press', 'input', 'digitalread'],
    blockJson: {
      kind: 'block',
      type: 'arduino_button_pressed',
      fields: { PIN: '2' },
    },
  },
  {
    categoryId: 'inputs',
    title: 'Read Analog Pin (A0–A5)',
    keywords: ['analog', 'potentiometer', 'knob', 'dial', 'light', 'sensor', 'a0', 'a5'],
    blockJson: {
      kind: 'block',
      type: 'arduino_analog_read',
      fields: { PIN: 'A0' },
    },
  },
  {
    categoryId: 'inputs',
    title: 'Read Ultrasonic Distance',
    keywords: ['ultrasonic', 'distance', 'sonar', 'hc-sr04', 'sensor', 'cm', 'trig', 'echo'],
    blockJson: {
      kind: 'block',
      type: 'arduino_ultrasonic_read',
      fields: { TRIG: '9', ECHO: '10' },
    },
  },

  // Sound & Buzzer
  {
    categoryId: 'sound',
    title: 'Play Musical Note (C4–B4)',
    keywords: ['note', 'music', 'c4', 'd4', 'e4', 'f4', 'g4', 'a4', 'b4', 'buzzer', 'song'],
    blockJson: {
      kind: 'block',
      type: 'arduino_buzzer_note',
      fields: { NOTE: '262', PIN: '8' },
      inputs: {
        DURATION: {
          shadow: { type: 'math_number', fields: { NUM: 0.5 } },
        },
      },
    },
  },
  {
    categoryId: 'sound',
    title: 'Play Tone (Hz)',
    keywords: ['tone', 'frequency', 'hz', 'buzzer', 'piezo', 'sound', 'theremin'],
    blockJson: {
      kind: 'block',
      type: 'arduino_buzzer_tone_continuous',
      fields: { PIN: '8' },
      inputs: {
        FREQ: {
          shadow: { type: 'math_number', fields: { NUM: 440 } },
        },
      },
    },
  },
  {
    categoryId: 'sound',
    title: 'Stop Tone',
    keywords: ['stop', 'notone', 'mute', 'silence', 'buzzer', 'sound'],
    blockJson: {
      kind: 'block',
      type: 'arduino_buzzer_stop',
      fields: { PIN: '8' },
    },
  },

  // Motors & RGB
  {
    categoryId: 'motors',
    title: 'Set RGB LED Color',
    keywords: ['rgb', 'color', 'led', 'red', 'green', 'blue', 'rainbow'],
    blockJson: {
      kind: 'block',
      type: 'arduino_rgb_led',
      fields: { R_PIN: '9', G_PIN: '10', B_PIN: '11', COLOR: '#00E5FF' },
    },
  },
  {
    categoryId: 'motors',
    title: 'Set DC Motor Speed',
    keywords: ['dc', 'motor', 'wheel', 'drive', 'forward', 'backward', 'speed', 'robot'],
    blockJson: {
      kind: 'block',
      type: 'arduino_dc_motor',
      fields: { DIR_PIN: '4', PWM_PIN: '5', DIRECTION: 'FORWARD' },
      inputs: {
        SPEED: {
          shadow: { type: 'math_number', fields: { NUM: 200 } },
        },
      },
    },
  },
  {
    categoryId: 'motors',
    title: 'Move Servo on Pin',
    keywords: ['servo', 'motor', 'angle', 'rotate', 'gate', 'degrees'],
    blockJson: {
      kind: 'block',
      type: 'arduino_servo_move',
      fields: { PIN: '6' },
      inputs: {
        ANGLE: {
          shadow: { type: 'math_number', fields: { NUM: 90 } },
        },
      },
    },
  },

  // Control
  {
    categoryId: 'control',
    title: 'Wait seconds',
    keywords: ['wait', 'delay', 'pause', 'sleep', 'seconds', 'time'],
    blockJson: {
      kind: 'block',
      type: 'arduino_wait',
      inputs: {
        SECONDS: {
          shadow: { type: 'math_number', fields: { NUM: 1 } },
        },
      },
    },
  },
  {
    categoryId: 'control',
    title: 'Repeat times',
    keywords: ['repeat', 'for', 'loop', 'times', 'count'],
    blockJson: {
      kind: 'block',
      type: 'arduino_repeat',
      inputs: {
        TIMES: {
          shadow: { type: 'math_number', fields: { NUM: 5 } },
        },
      },
    },
  },
  {
    categoryId: 'control',
    title: 'If / Else',
    keywords: ['if', 'else', 'condition', 'branch', 'decision'],
    blockJson: {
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
                shadow: { type: 'math_number', fields: { NUM: 20 } },
              },
            },
          },
        },
      },
    },
  },

  // Logic & Math
  {
    categoryId: 'logic',
    title: 'Compare (=, !=, <, >)',
    keywords: ['compare', 'equal', 'less', 'greater', 'logic', 'threshold'],
    blockJson: {
      kind: 'block',
      type: 'arduino_compare',
      fields: { OP: 'LT' },
      inputs: {
        RIGHT: {
          shadow: { type: 'math_number', fields: { NUM: 20 } },
        },
      },
    },
  },
  {
    categoryId: 'logic',
    title: 'AND / OR',
    keywords: ['and', 'or', 'boolean', 'logic', 'both', 'either'],
    blockJson: {
      kind: 'block',
      type: 'arduino_logic_op',
      fields: { OP: 'AND' },
    },
  },
  {
    categoryId: 'logic',
    title: 'NOT',
    keywords: ['not', 'invert', 'boolean', 'logic'],
    blockJson: {
      kind: 'block',
      type: 'arduino_logic_not',
    },
  },
  {
    categoryId: 'logic',
    title: 'Math (+, -, *, /)',
    keywords: ['math', 'add', 'subtract', 'multiply', 'divide', 'calculate'],
    blockJson: {
      kind: 'block',
      type: 'arduino_math_op',
      fields: { OP: 'ADD' },
      inputs: {
        LEFT: { shadow: { type: 'math_number', fields: { NUM: 1 } } },
        RIGHT: { shadow: { type: 'math_number', fields: { NUM: 1 } } },
      },
    },
  },
  {
    categoryId: 'logic',
    title: 'Map (0–1023 to 0–180)',
    keywords: ['map', 'scale', 'range', 'convert', 'servo', 'analog', 'potentiometer'],
    blockJson: {
      kind: 'block',
      type: 'arduino_map_range',
      fields: { FROM_LOW: 0, FROM_HIGH: 1023, TO_LOW: 0, TO_HIGH: 180 },
      inputs: {
        VALUE: {
          block: { type: 'arduino_analog_read', fields: { PIN: 'A0' } },
        },
      },
    },
  },
  {
    categoryId: 'logic',
    title: 'Random min to max',
    keywords: ['random', 'dice', 'luck', 'number', 'chance'],
    blockJson: {
      kind: 'block',
      type: 'arduino_random',
      inputs: {
        MIN: { shadow: { type: 'math_number', fields: { NUM: 1 } } },
        MAX: { shadow: { type: 'math_number', fields: { NUM: 10 } } },
      },
    },
  },
  {
    categoryId: 'logic',
    title: 'Number',
    keywords: ['number', 'value', 'math', 'constant'],
    blockJson: {
      kind: 'block',
      type: 'math_number',
      fields: { NUM: 10 },
    },
  },

  // Variables & Serial
  {
    categoryId: 'variables',
    title: 'Set Variable',
    keywords: ['variable', 'set', 'store', 'assign', 'counter'],
    blockJson: {
      kind: 'block',
      type: 'arduino_var_set',
      fields: { VAR: 'counter' },
      inputs: {
        VALUE: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
      },
    },
  },
  {
    categoryId: 'variables',
    title: 'Change Variable by',
    keywords: ['variable', 'change', 'increment', 'add', 'counter'],
    blockJson: {
      kind: 'block',
      type: 'arduino_var_change',
      fields: { VAR: 'counter' },
      inputs: {
        DELTA: { shadow: { type: 'math_number', fields: { NUM: 1 } } },
      },
    },
  },
  {
    categoryId: 'variables',
    title: 'Get Variable',
    keywords: ['variable', 'get', 'read', 'counter'],
    blockJson: {
      kind: 'block',
      type: 'arduino_var_get',
      fields: { VAR: 'counter' },
    },
  },
  {
    categoryId: 'variables',
    title: 'Serial Print Line',
    keywords: ['serial', 'println', 'print', 'monitor', 'log', 'debug'],
    blockJson: {
      kind: 'block',
      type: 'arduino_serial_print',
      fields: { LABEL: 'Value' },
      inputs: {
        VALUE: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
      },
    },
  },
];

export function getFlyoutBlocksForCategory(
  categoryId: ToolboxCategoryId,
): Record<string, unknown>[] {
  return TOOLBOX_BLOCKS.filter((b) => b.categoryId === categoryId).map((b) => b.blockJson);
}

export function searchToolboxBlocks(query: string): Record<string, unknown>[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return TOOLBOX_BLOCKS.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.includes(q)),
  ).map((b) => b.blockJson);
}

export function getFullCategoryToolboxConfig() {
  return {
    kind: 'categoryToolbox',
    contents: TOOLBOX_CATEGORIES.map((cat) => ({
      kind: 'category',
      name: cat.name,
      colour: cat.colour,
      contents: getFlyoutBlocksForCategory(cat.id),
    })),
  };
}
