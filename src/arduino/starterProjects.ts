export interface StarterProject {
  id: string;
  name: string;
  subtitle: string;
  recommendedBoard: 'uno-hc05' | 'nano' | 'esp32-ble';
  workspaceState: Record<string, unknown>;
}

export const STARTER_PROJECTS: StarterProject[] = [
  {
    id: 'blinking-led',
    name: 'Blinking LED',
    subtitle: 'Classic Pin 13 heartbeat blink',
    recommendedBoard: 'uno-hc05',
    workspaceState: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'arduino_on_start',
            id: 'start_blink',
            x: 42,
            y: 36,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_led_digital',
                  id: 'init_led',
                  fields: { PIN: '13', STATE: 'LOW' },
                },
              },
            },
          },
          {
            type: 'arduino_forever',
            id: 'loop_blink',
            x: 42,
            y: 174,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_led_digital',
                  id: 'blink_on',
                  fields: { PIN: '13', STATE: 'HIGH' },
                  next: {
                    block: {
                      type: 'arduino_wait',
                      id: 'wait_on',
                      inputs: {
                        SECONDS: {
                          shadow: {
                            type: 'math_number',
                            id: 'num_on',
                            fields: { NUM: 0.5 },
                          },
                        },
                      },
                      next: {
                        block: {
                          type: 'arduino_led_digital',
                          id: 'blink_off',
                          fields: { PIN: '13', STATE: 'LOW' },
                          next: {
                            block: {
                              type: 'arduino_wait',
                              id: 'wait_off',
                              inputs: {
                                SECONDS: {
                                  shadow: {
                                    type: 'math_number',
                                    id: 'num_off',
                                    fields: { NUM: 0.5 },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: 'traffic-light',
    name: 'Traffic Light',
    subtitle: 'Green (11), Yellow (12), Red (13) sequence',
    recommendedBoard: 'uno-hc05',
    workspaceState: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'arduino_forever',
            id: 'loop_traffic',
            x: 42,
            y: 36,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_led_digital',
                  id: 'green_on',
                  fields: { PIN: '11', STATE: 'HIGH' },
                  next: {
                    block: {
                      type: 'arduino_wait',
                      id: 'wait_green',
                      inputs: {
                        SECONDS: {
                          shadow: { type: 'math_number', id: 'n1', fields: { NUM: 2 } },
                        },
                      },
                      next: {
                        block: {
                          type: 'arduino_led_digital',
                          id: 'green_off',
                          fields: { PIN: '11', STATE: 'LOW' },
                          next: {
                            block: {
                              type: 'arduino_led_digital',
                              id: 'yellow_on',
                              fields: { PIN: '12', STATE: 'HIGH' },
                              next: {
                                block: {
                                  type: 'arduino_wait',
                                  id: 'wait_yellow',
                                  inputs: {
                                    SECONDS: {
                                      shadow: { type: 'math_number', id: 'n2', fields: { NUM: 1 } },
                                    },
                                  },
                                  next: {
                                    block: {
                                      type: 'arduino_led_digital',
                                      id: 'yellow_off',
                                      fields: { PIN: '12', STATE: 'LOW' },
                                      next: {
                                        block: {
                                          type: 'arduino_led_digital',
                                          id: 'red_on',
                                          fields: { PIN: '13', STATE: 'HIGH' },
                                          next: {
                                            block: {
                                              type: 'arduino_wait',
                                              id: 'wait_red',
                                              inputs: {
                                                SECONDS: {
                                                  shadow: {
                                                    type: 'math_number',
                                                    id: 'n3',
                                                    fields: { NUM: 2 },
                                                  },
                                                },
                                              },
                                              next: {
                                                block: {
                                                  type: 'arduino_led_digital',
                                                  id: 'red_off',
                                                  fields: { PIN: '13', STATE: 'LOW' },
                                                },
                                              },
                                            },
                                          },
                                        },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: 'ultrasonic-alarm',
    name: 'Ultrasonic Distance Alarm',
    subtitle: 'Triggers LED & Servo gate when object < 20 cm',
    recommendedBoard: 'uno-hc05',
    workspaceState: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'arduino_on_start',
            id: 'start_alarm',
            x: 42,
            y: 36,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_servo_move',
                  id: 'servo_home',
                  fields: { PIN: '6' },
                  inputs: {
                    ANGLE: {
                      shadow: { type: 'math_number', id: 'ang_0', fields: { NUM: 0 } },
                    },
                  },
                },
              },
            },
          },
          {
            type: 'arduino_forever',
            id: 'loop_alarm',
            x: 42,
            y: 174,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_if_else',
                  id: 'if_close',
                  inputs: {
                    CONDITION: {
                      block: {
                        type: 'arduino_compare',
                        id: 'cmp_dist',
                        fields: { OP: 'LT' },
                        inputs: {
                          LEFT: {
                            block: {
                              type: 'arduino_ultrasonic_read',
                              id: 'us_read',
                              fields: { TRIG: '9', ECHO: '10' },
                            },
                          },
                          RIGHT: {
                            shadow: { type: 'math_number', id: 'thresh_20', fields: { NUM: 20 } },
                          },
                        },
                      },
                    },
                    THEN: {
                      block: {
                        type: 'arduino_led_digital',
                        id: 'alarm_led_on',
                        fields: { PIN: '13', STATE: 'HIGH' },
                        next: {
                          block: {
                            type: 'arduino_servo_move',
                            id: 'servo_alert',
                            fields: { PIN: '6' },
                            inputs: {
                              ANGLE: {
                                shadow: { type: 'math_number', id: 'ang_90', fields: { NUM: 90 } },
                              },
                            },
                          },
                        },
                      },
                    },
                    ELSE: {
                      block: {
                        type: 'arduino_led_digital',
                        id: 'alarm_led_off',
                        fields: { PIN: '13', STATE: 'LOW' },
                        next: {
                          block: {
                            type: 'arduino_servo_move',
                            id: 'servo_idle',
                            fields: { PIN: '6' },
                            inputs: {
                              ANGLE: {
                                shadow: {
                                  type: 'math_number',
                                  id: 'ang_idle',
                                  fields: { NUM: 0 },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                  next: {
                    block: {
                      type: 'arduino_wait',
                      id: 'wait_poll',
                      inputs: {
                        SECONDS: {
                          shadow: { type: 'math_number', id: 'n_poll', fields: { NUM: 0.2 } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: 'theremin-light-buzzer',
    name: 'Theremin Light Buzzer',
    subtitle: 'Maps A0 sensor to musical pitch on Piezo D8',
    recommendedBoard: 'uno-hc05',
    workspaceState: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'arduino_forever',
            id: 'loop_theremin',
            x: 42,
            y: 36,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_var_set',
                  id: 'set_pitch',
                  fields: { VAR: 'pitchHz' },
                  inputs: {
                    VALUE: {
                      block: {
                        type: 'arduino_map_range',
                        id: 'map_pitch',
                        fields: {
                          FROM_LOW: 0,
                          FROM_HIGH: 1023,
                          TO_LOW: 220,
                          TO_HIGH: 880,
                        },
                        inputs: {
                          VALUE: {
                            block: {
                              type: 'arduino_analog_read',
                              id: 'read_a0',
                              fields: { PIN: 'A0' },
                            },
                          },
                        },
                      },
                    },
                  },
                  next: {
                    block: {
                      type: 'arduino_buzzer_tone_continuous',
                      id: 'play_pitch',
                      fields: { PIN: '8' },
                      inputs: {
                        FREQ: {
                          block: {
                            type: 'arduino_var_get',
                            id: 'get_pitch',
                            fields: { VAR: 'pitchHz' },
                          },
                        },
                      },
                      next: {
                        block: {
                          type: 'arduino_serial_print',
                          id: 'print_pitch',
                          fields: { LABEL: 'Pitch Hz' },
                          inputs: {
                            VALUE: {
                              block: {
                                type: 'arduino_var_get',
                                id: 'get_pitch_log',
                                fields: { VAR: 'pitchHz' },
                              },
                            },
                          },
                          next: {
                            block: {
                              type: 'arduino_wait',
                              id: 'wait_theremin',
                              inputs: {
                                SECONDS: {
                                  shadow: {
                                    type: 'math_number',
                                    id: 'n_th',
                                    fields: { NUM: 0.15 },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: 'button-servo-gate',
    name: 'Button-Controlled Servo Gate',
    subtitle: 'Opens Servo D6 & green LED when Button D2 pressed',
    recommendedBoard: 'uno-hc05',
    workspaceState: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'arduino_on_start',
            id: 'start_gate',
            x: 42,
            y: 36,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_servo_move',
                  id: 'gate_init',
                  fields: { PIN: '6' },
                  inputs: {
                    ANGLE: {
                      shadow: { type: 'math_number', id: 'g_ang0', fields: { NUM: 0 } },
                    },
                  },
                },
              },
            },
          },
          {
            type: 'arduino_forever',
            id: 'loop_gate',
            x: 42,
            y: 174,
            inputs: {
              DO: {
                block: {
                  type: 'arduino_if_else',
                  id: 'if_btn',
                  inputs: {
                    CONDITION: {
                      block: {
                        type: 'arduino_button_pressed',
                        id: 'btn_d2',
                        fields: { PIN: '2' },
                      },
                    },
                    THEN: {
                      block: {
                        type: 'arduino_servo_move',
                        id: 'gate_open',
                        fields: { PIN: '6' },
                        inputs: {
                          ANGLE: {
                            shadow: { type: 'math_number', id: 'g_ang90', fields: { NUM: 90 } },
                          },
                        },
                        next: {
                          block: {
                            type: 'arduino_led_digital',
                            id: 'gate_led_on',
                            fields: { PIN: '13', STATE: 'HIGH' },
                            next: {
                              block: {
                                type: 'arduino_buzzer_note',
                                id: 'gate_chime',
                                fields: { NOTE: '392', PIN: '8' },
                                inputs: {
                                  DURATION: {
                                    shadow: {
                                      type: 'math_number',
                                      id: 'g_dur',
                                      fields: { NUM: 0.2 },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                    ELSE: {
                      block: {
                        type: 'arduino_servo_move',
                        id: 'gate_close',
                        fields: { PIN: '6' },
                        inputs: {
                          ANGLE: {
                            shadow: { type: 'math_number', id: 'g_ang_c', fields: { NUM: 0 } },
                          },
                        },
                        next: {
                          block: {
                            type: 'arduino_led_digital',
                            id: 'gate_led_off',
                            fields: { PIN: '13', STATE: 'LOW' },
                          },
                        },
                      },
                    },
                  },
                  next: {
                    block: {
                      type: 'arduino_wait',
                      id: 'gate_wait',
                      inputs: {
                        SECONDS: {
                          shadow: { type: 'math_number', id: 'g_w', fields: { NUM: 0.15 } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
];
