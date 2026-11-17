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
            x: 36,
            y: 32,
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
            x: 36,
            y: 168,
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
            x: 36,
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
            x: 36,
            y: 32,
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
            x: 36,
            y: 168,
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
];
