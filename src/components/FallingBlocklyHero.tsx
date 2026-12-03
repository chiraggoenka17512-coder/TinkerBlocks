import { useCallback, useEffect, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import { useReducedMotion } from 'motion/react';
import { Box, Code2, LogIn, RotateCcw } from 'lucide-react';
import { registerArduinoBlocks } from '../arduino/blocks';

interface FallingBlocklyHeroProps {
  authBusy: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onEnterGuestMode: (starterId?: string) => void;
  onOpenCircuitLab: () => void;
}

interface BlockSpriteTexture {
  key: string;
  img: HTMLImageElement;
  w: number;
  h: number;
}

interface AnimatedPileBlock {
  id: number;
  sprite: BlockSpriteTexture;
  w: number;
  h: number;
  // Choreographed flight & resting pose
  startX: number;
  startY: number;
  startAngle: number;
  targetX: number;
  targetY: number;
  targetAngle: number;
  spawnDelay: number;
  fallDuration: number;
  settleAmp: number;
  // Smooth, oscillation-free hover nudge offsets (exponentially eased)
  nudgeX: number;
  nudgeY: number;
  nudgeAngle: number;
}

const CREAM_BG_HEX = '#FAF6EE';

/**
 * Curated, authentic Blockly Zelos block roster.
 * Index 0 is ALWAYS `arduino_on_start`, index 1 is ALWAYS `arduino_forever`,
 * followed by compact, vibrant actuator, display, sensor, sound, and logic blocks.
 */
const SHOWCASE_BLOCK_SPECS: Array<{
  key: string;
  type: string;
  fields?: Record<string, string | number>;
}> = [
  { key: 'on_start', type: 'arduino_on_start' },
  { key: 'forever', type: 'arduino_forever' },
  { key: 'led_on', type: 'arduino_led_digital', fields: { PIN: '13', STATE: 'HIGH' } },
  { key: 'wait', type: 'arduino_wait_sec' },
  { key: 'servo', type: 'arduino_servo_move', fields: { PIN: '6' } },
  { key: 'melody', type: 'arduino_buzzer_melody', fields: { PIN: '8', PRESET: 'VICTORY' } },
  { key: 'led_fade', type: 'arduino_led_fade', fields: { PIN: '9' } },
  { key: 'sevenseg', type: 'arduino_sevenseg_digit', fields: { PIN: '7' } },
  { key: 'serial', type: 'arduino_serial_print', fields: { LABEL: 'Temp' } },
  { key: 'ldr', type: 'arduino_ldr_read', fields: { PIN: 'A0' } },
  { key: 'dht', type: 'arduino_dht_read', fields: { PIN: '2', METRIC: 'TEMP' } },
  { key: 'btn', type: 'arduino_button_edge', fields: { PIN: '2' } },
  { key: 'sw', type: 'arduino_slideswitch_on', fields: { PIN: '4' } },
  { key: 'millis', type: 'arduino_millis' },
  { key: 'lcd', type: 'arduino_lcd_print', fields: { ROW: '0', COL: 0, TEXT: 'Hi!' } },
  { key: 'oled', type: 'arduino_oled_text', fields: { TEXT: '24C' } },
  { key: 'led_blink', type: 'arduino_led_blink', fields: { PIN: '9' } },
];

/**
 * Extracts exact Blockly Zelos SVG block textures by mounting an invisible
 * offscreen workspace once, cloning each rendered block's SVG with resolved computed
 * styles, rasterizing to crisp 2x DPR images, and immediately disposing the workspace.
 */
async function extractAuthenticBlocklyTextures(): Promise<BlockSpriteTexture[]> {
  registerArduinoBlocks();

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '-10000px';
  host.style.width = '760px';
  host.style.height = '560px';
  host.style.visibility = 'hidden';
  host.style.pointerEvents = 'none';
  host.style.overflow = 'hidden';
  document.body.appendChild(host);

  let workspace: Blockly.WorkspaceSvg | null = null;

  try {
    workspace = Blockly.inject(host, {
      renderer: 'zelos',
      readOnly: false,
      scrollbars: false,
      sounds: false,
    });

    const blocklyCssChunks: string[] = [];
    document.querySelectorAll('style').forEach((styleEl) => {
      const txt = styleEl.textContent || '';
      if (txt.includes('blockly') || txt.includes('zelos')) {
        blocklyCssChunks.push(txt);
      }
    });
    const fallbackCss = `
      .blocklyText {
        font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
        font-size: 13px;
        font-weight: 700;
        fill: #FFFFFF;
      }
      .blocklyEditableText > text, .blocklyDropdownText {
        fill: #0F172A;
      }
      .blocklyNonEditableText > rect, .blocklyEditableText > rect {
        fill: #FFFFFF;
        fill-opacity: 0.92;
      }
    `;
    const combinedCss = `${blocklyCssChunks.join('\n')}\n${fallbackCss}`;

    const textures: BlockSpriteTexture[] = [];

    for (const spec of SHOWCASE_BLOCK_SPECS) {
      if (!Blockly.Blocks[spec.type]) continue;
      const block = workspace.newBlock(spec.type);
      if (spec.fields) {
        for (const [k, v] of Object.entries(spec.fields)) {
          try {
            block.setFieldValue(String(v), k);
          } catch {
            // Skip fields that do not accept preset value
          }
        }
      }

      // Attach clean numeric shadows so inputs render populated and genuine
      for (const input of block.inputList) {
        if (
          input.type === Blockly.inputs.inputTypes.VALUE &&
          input.connection &&
          !input.connection.isConnected() &&
          Blockly.Blocks['math_number']
        ) {
          const check = input.connection.getCheck();
          if (!check || check.includes('Number')) {
            const numBlock = workspace.newBlock('math_number');
            const defaultVal =
              input.name === 'SECONDS' || input.name === 'INTERVAL'
                ? '1'
                : input.name === 'ANGLE'
                  ? '90'
                  : input.name === 'TIMES'
                    ? '3'
                    : '7';
            numBlock.setFieldValue(defaultVal, 'NUM');
            numBlock.setShadow(true);
            numBlock.initSvg();
            numBlock.render();
            try {
              input.connection.connect(numBlock.outputConnection!);
            } catch {
              numBlock.dispose(false);
            }
          }
        }
      }

      block.initSvg();
      block.render();

      const svgRoot = block.getSvgRoot();
      const bbox = svgRoot.getBBox();
      if (bbox.width < 12 || bbox.height < 12) {
        block.dispose(false);
        continue;
      }

      const clone = svgRoot.cloneNode(true) as SVGGElement;
      clone.removeAttribute('transform');

      const origEls = svgRoot.querySelectorAll('path, rect, circle, text, tspan, line, polygon');
      const cloneEls = clone.querySelectorAll('path, rect, circle, text, tspan, line, polygon');
      origEls.forEach((origEl, idx) => {
        const target = cloneEls[idx];
        if (!target) return;
        const cs = window.getComputedStyle(origEl);
        if (cs.fill && cs.fill !== 'none') target.setAttribute('fill', cs.fill);
        if (cs.fillOpacity && cs.fillOpacity !== '1') {
          target.setAttribute('fill-opacity', cs.fillOpacity);
        }
        if (cs.stroke && cs.stroke !== 'none') target.setAttribute('stroke', cs.stroke);
        if (cs.strokeWidth && cs.strokeWidth !== '0px') {
          target.setAttribute('stroke-width', cs.strokeWidth);
        }
        if (origEl.tagName.toLowerCase() === 'text' || origEl.tagName.toLowerCase() === 'tspan') {
          target.setAttribute('font-family', cs.fontFamily || 'system-ui, sans-serif');
          target.setAttribute('font-size', cs.fontSize || '13px');
          target.setAttribute('font-weight', cs.fontWeight || '700');
        }
      });

      const pad = 4;
      const w = Math.ceil(bbox.width + pad * 2);
      const h = Math.ceil(bbox.height + pad * 2);
      const serializer = new XMLSerializer();
      const innerMarkup = serializer.serializeToString(clone);

      const svgDoc = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}" class="zelos-renderer classic-theme">
          <defs>
            <style><![CDATA[${combinedCss}]]></style>
          </defs>
          <g transform="translate(${(-bbox.x + pad).toFixed(2)}, ${(-bbox.y + pad).toFixed(2)})">
            ${innerMarkup}
          </g>
        </svg>
      `;

      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgDoc)}`;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = dataUrl;
      });

      if (img) {
        textures.push({
          key: spec.key,
          img,
          w,
          h,
        });
      }

      block.dispose(false);
    }

    return textures;
  } finally {
    if (workspace) {
      workspace.dispose();
    }
    host.remove();
  }
}

interface HeroTextMetrics {
  titleFontSize: number;
  taglineFontSize: number;
  detailFontSize: number;
  titleCenterY: number;
  taglineY: number;
  detailY: number;
  ctaTopY: number;
  titleHalfWidth: number;
}

function getHeroTextMetrics(width: number, height: number): HeroTextMetrics {
  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;

  const titleFontSize = Math.round(
    Math.max(54, Math.min(134, isMobile ? width * 0.148 : isTablet ? width * 0.108 : width * 0.094)),
  );
  const taglineFontSize = Math.round(
    Math.max(18, Math.min(31, isMobile ? width * 0.046 : width * 0.0225)),
  );
  const detailFontSize = Math.round(
    Math.max(13, Math.min(17.5, isMobile ? width * 0.033 : width * 0.0128)),
  );

  // Place commanding typography squarely in the lush upper-middle heart of the sand pile
  const titleCenterY = Math.round(height * (isMobile ? 0.48 : 0.49));
  const taglineY = titleCenterY + Math.round(titleFontSize * 0.68);
  const detailY = taglineY + Math.round(taglineFontSize * 1.4);
  const ctaTopY = Math.min(height - 96, detailY + Math.round(detailFontSize * 2.3));

  return {
    titleFontSize,
    taglineFontSize,
    detailFontSize,
    titleCenterY,
    taglineY,
    detailY,
    ctaTopY,
    titleHalfWidth: titleFontSize * 3.55,
  };
}

/**
 * Builds a brisk, sculptural sand-pile animation using larger, bolder Blockly blocks
 * so fewer blocks need to fall while still forming a dense, gap-free dome mound.
 */
function buildChoreographedSandPile(
  sprites: BlockSpriteTexture[],
  width: number,
  height: number,
  seedOffset = 1,
): { blocks: AnimatedPileBlock[]; revealTime: number } {
  if (sprites.length === 0) return { blocks: [], revealTime: 2.5 };

  let s = 7919 + seedOffset * 271;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const isMobile = width < 640;
  // Generous, crisp block scale so fewer blocks are needed to build the mound
  const baseScale = isMobile ? 0.72 : width < 1024 ? 0.84 : 0.94;
  const maxBlockWidth = Math.min(350, Math.max(195, width * (isMobile ? 0.56 : 0.29)));

  const sizeSprite = (sprite: BlockSpriteTexture) => {
    const scale = Math.min(baseScale, maxBlockWidth / Math.max(1, sprite.w));
    return {
      w: Math.round(sprite.w * scale),
      h: Math.round(sprite.h * scale),
    };
  };

  const metrics = getHeroTextMetrics(width, height);
  const restSprites = sprites.length > 2 ? sprites.slice(2) : sprites;
  const pickRestSprite = (idx: number) => restSprites[idx % restSprites.length];

  // Sand pile rises from the bottom edge up generously past the top of `TinkerBlocks`
  const pileBottomY = height + 16;
  const pilePeakY = Math.max(
    height * 0.19,
    metrics.titleCenterY - metrics.titleFontSize * 0.94,
  );
  const pileHeight = Math.max(240, pileBottomY - pilePeakY);
  const layerStepY = isMobile ? 31 : 37;
  const numLayers = Math.max(8, Math.min(12, Math.ceil(pileHeight / layerStepY)));

  interface SlotSpec {
    sprite: BlockSpriteTexture;
    w: number;
    h: number;
    targetX: number;
    targetY: number;
    targetAngle: number;
  }

  const slots: SlotSpec[] = [];
  let spriteCursor = 0;

  // 1) Iconic solo opening drops: `On Start` first, then `Forever`
  const onStartSprite = sprites[0];
  const onStartDim = sizeSprite(onStartSprite);
  slots.push({
    sprite: onStartSprite,
    w: onStartDim.w,
    h: onStartDim.h,
    targetX: width * 0.5 + (rand() - 0.5) * 20,
    targetY: height - onStartDim.h * 0.42,
    targetAngle: -0.06 + (rand() - 0.5) * 0.04,
  });

  if (sprites.length > 1) {
    const foreverSprite = sprites[1];
    const foreverDim = sizeSprite(foreverSprite);
    slots.push({
      sprite: foreverSprite,
      w: foreverDim.w,
      h: foreverDim.h,
      targetX: width * 0.5 + (rand() > 0.5 ? 1 : -1) * Math.min(165, width * 0.16),
      targetY: height - foreverDim.h * 0.46 - 8,
      targetAngle: 0.07 + (rand() - 0.5) * 0.04,
    });
  }

  // 2) Sculpted bottom-to-top sand-pile layers with larger blocks & fewer total pieces
  for (let layer = 0; layer < numLayers; layer++) {
    const t = layer / Math.max(1, numLayers - 1); // 0 = floor, 1 = mound peak
    const baseY = pileBottomY - t * pileHeight - 16;

    const minTopHalfWidth = Math.min(width * 0.45, metrics.titleHalfWidth + 74);
    const bottomHalfWidth = width * 0.56;
    const taper = Math.pow(t, 1.25);
    const halfSpan = bottomHalfWidth + (minTopHalfWidth - bottomHalfWidth) * taper;

    const avgStepX = isMobile ? 132 : 176;
    const countInLayer = Math.max(
      isMobile ? 3 : 4,
      Math.round((halfSpan * 2) / avgStepX) + 1,
    );

    const layerSlots: SlotSpec[] = [];
    for (let j = 0; j < countInLayer; j++) {
      const u = countInLayer === 1 ? 0.5 : j / (countInLayer - 1);
      const normFromCenter = (u - 0.5) * 2;
      const sprite = pickRestSprite(spriteCursor++);
      const dim = sizeSprite(sprite);

      const jitterX = (rand() - 0.5) * (avgStepX * 0.42);
      const tx = Math.max(
        dim.w * 0.34,
        Math.min(width - dim.w * 0.34, width * 0.5 + normFromCenter * halfSpan + jitterX),
      );

      // Gentle sand-pile dome curve tapering toward left/right flanks
      const domeDrop = normFromCenter * normFromCenter * (24 + t * 54);
      const jitterY = (rand() - 0.5) * 14;
      const ty = Math.min(height - dim.h * 0.28, baseY + domeDrop + jitterY);

      const slopeTilt = normFromCenter * 0.13;
      const chaoticTilt = (rand() - 0.5) * 0.24;
      const targetAngle = Math.max(-0.24, Math.min(0.24, slopeTilt + chaoticTilt));

      layerSlots.push({
        sprite,
        w: dim.w,
        h: dim.h,
        targetX: tx,
        targetY: ty,
        targetAngle,
      });
    }

    // Shuffle left/right arrival within each layer for organic chaotic sand stacking
    for (let k = layerSlots.length - 1; k > 0; k--) {
      const swap = Math.floor(rand() * (k + 1));
      const tmp = layerSlots[k];
      layerSlots[k] = layerSlots[swap];
      layerSlots[swap] = tmp;
    }

    slots.push(...layerSlots);
  }

  // 3) Compact filler pass guaranteeing solid coverage behind `TinkerBlocks` & tagline
  const fillerCount = isMobile ? 5 : 7;
  for (let f = 0; f < fillerCount; f++) {
    const sprite = pickRestSprite(spriteCursor++);
    const dim = sizeSprite(sprite);
    const u = f / (fillerCount - 1);
    const tx =
      width * 0.5 +
      (u - 0.5) * Math.min(width * 0.76, metrics.titleHalfWidth * 2.02) +
      (rand() - 0.5) * 26;
    const bandTop = metrics.titleCenterY - metrics.titleFontSize * 0.52;
    const bandBottom = metrics.detailY + 22;
    const ty = bandTop + rand() * Math.max(36, bandBottom - bandTop);

    const insertIdx = Math.min(slots.length, Math.floor(slots.length * (0.62 + rand() * 0.32)));
    slots.splice(insertIdx, 0, {
      sprite,
      w: dim.w,
      h: dim.h,
      targetX: Math.max(dim.w * 0.36, Math.min(width - dim.w * 0.36, tx)),
      targetY: ty,
      targetAngle: (rand() - 0.5) * 0.2,
    });
  }

  // 4) Brisk, snappy one-by-one timing:
  //    On Start (0.14s) -> Forever (0.58s) -> Block 3 (0.94s) -> Block 4 (1.22s)
  //    -> Fast accelerating sand cascade finishing around ~2.75s!
  const total = slots.length;
  let cumulativeDelay = 0.14;
  let titleCoveredTime = 2.4;
  let titleHits = 0;

  const blocks: AnimatedPileBlock[] = slots.map((slot, i) => {
    let spawnDelay: number;
    let fallDuration: number;

    if (i === 0) {
      spawnDelay = 0.14;
      fallDuration = 0.42;
      cumulativeDelay = spawnDelay;
    } else if (i === 1) {
      spawnDelay = 0.58;
      fallDuration = 0.4;
      cumulativeDelay = spawnDelay;
    } else if (i === 2) {
      spawnDelay = 0.94;
      fallDuration = 0.36;
      cumulativeDelay = spawnDelay;
    } else if (i === 3) {
      spawnDelay = 1.22;
      fallDuration = 0.34;
      cumulativeDelay = spawnDelay;
    } else {
      const p = (i - 4) / Math.max(1, total - 4);
      const step = Math.max(0.022, 0.115 * Math.pow(1 - p * 0.86, 1.75));
      cumulativeDelay += step;
      spawnDelay = cumulativeDelay;
      fallDuration = Math.max(0.24, 0.34 - p * 0.09);
    }

    if (
      slot.targetY <= metrics.titleCenterY + 34 &&
      Math.abs(slot.targetX - width * 0.5) <= metrics.titleHalfWidth
    ) {
      titleHits++;
      if (titleHits === 5) {
        titleCoveredTime = spawnDelay + fallDuration;
      }
    }

    const driftX = (rand() - 0.5) * (i < 2 ? 16 : 36);
    const spinOffset = (rand() - 0.5) * (i < 2 ? 0.1 : 0.24);

    return {
      id: i,
      sprite: slot.sprite,
      w: slot.w,
      h: slot.h,
      startX: slot.targetX + driftX,
      startY: -slot.h - 24 - (i > 3 ? rand() * 22 : 0),
      startAngle: slot.targetAngle + spinOffset,
      targetX: slot.targetX,
      targetY: slot.targetY,
      targetAngle: slot.targetAngle,
      spawnDelay,
      fallDuration,
      settleAmp: i < 2 ? 6.5 : 3.5 + rand() * 2.5,
      nudgeX: 0,
      nudgeY: 0,
      nudgeAngle: 0,
    };
  });

  return {
    blocks,
    revealTime: Math.min(cumulativeDelay + 0.26, Math.max(2.15, titleCoveredTime)),
  };
}

/**
 * Evaluates a block's exact choreographed pose:
 * - `landed: false` while falling in mid-air (NEVER shows knockout text!)
 * - `landed: true` once seated in the sand pile, using a single smooth, critically-damped
 *   cushion settle (zero rapid oscillation, zero twitching).
 */
function evaluateBlockPose(
  b: AnimatedPileBlock,
  elapsed: number,
): { visible: boolean; landed: boolean; x: number; y: number; angle: number } {
  const localT = elapsed - b.spawnDelay;
  if (localT < 0) {
    return {
      visible: false,
      landed: false,
      x: b.startX,
      y: b.startY,
      angle: b.startAngle,
    };
  }

  if (localT < b.fallDuration) {
    const p = localT / b.fallDuration;
    const easeGravity = p * p;
    const easeOut = 1 - (1 - p) * (1 - p);
    return {
      visible: true,
      landed: false,
      x: b.startX + (b.targetX - b.startX) * easeOut,
      y: b.startY + (b.targetY - b.startY) * easeGravity,
      angle: b.startAngle + (b.targetAngle - b.startAngle) * easeOut,
    };
  }

  // Smooth single half-wave cushion settle (0.18s) — completely free of jitter/cusps
  const sinceImpact = localT - b.fallDuration;
  let settleY = 0;
  if (sinceImpact < 0.18) {
    const u = sinceImpact / 0.18;
    settleY = Math.sin(u * Math.PI) * (1 - u) * b.settleAmp;
  }

  return {
    visible: true,
    landed: true,
    x: b.targetX + b.nudgeX,
    y: b.targetY + settleY + b.nudgeY,
    angle: b.targetAngle + b.nudgeAngle,
  };
}

/**
 * Composites the exact light-cream (#FAF6EE) hero wordmark & details strictly onto
 * pixels covered by **settled/landed** blocks (`source-atop`).
 * Blocks still falling in mid-air are NOT on this buffer, so the title NEVER flashes
 * on falling blocks—it emerges strictly as the pile climbs behind it.
 */
function paintKnockoutHeroTextOnSettledPile(
  bCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
): HeroTextMetrics {
  const m = getHeroTextMetrics(width, height);
  const isMobile = width < 640;

  bCtx.save();
  bCtx.globalCompositeOperation = 'source-atop';

  // 1) Deeper sculpted radial contrast glaze strictly clipped to settled block pixels
  //    (100% invisible on bare cream canvas; gives luminous cinema-grade pop once piled)
  const centerY = (m.titleCenterY + m.detailY) * 0.5;
  const rx = Math.max(300, Math.min(width * 0.52, m.titleHalfWidth * 1.56));
  const ry = Math.max(150, (m.detailY - m.titleCenterY) * 1.85);

  bCtx.save();
  bCtx.translate(width / 2, centerY);
  bCtx.scale(1, ry / rx);
  const grad = bCtx.createRadialGradient(0, 0, rx * 0.16, 0, 0, rx);
  grad.addColorStop(0, 'rgba(6, 17, 26, 0.86)');
  grad.addColorStop(0.54, 'rgba(6, 17, 26, 0.68)');
  grad.addColorStop(0.84, 'rgba(6, 17, 26, 0.28)');
  grad.addColorStop(1, 'rgba(6, 17, 26, 0.06)');
  bCtx.fillStyle = grad;
  bCtx.fillRect(-width, -height * 2, width * 2, height * 4);
  bCtx.restore();

  // 2) Exact #FAF6EE cream typography strictly onto settled block pixels
  bCtx.fillStyle = CREAM_BG_HEX;
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.shadowColor = 'rgba(4, 12, 20, 0.72)';
  bCtx.shadowBlur = 16;
  bCtx.shadowOffsetX = 0;
  bCtx.shadowOffsetY = 3;

  bCtx.font = `800 ${m.titleFontSize}px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;
  bCtx.fillText('TinkerBlocks', width / 2, m.titleCenterY);

  bCtx.shadowBlur = 11;
  bCtx.font = `700 ${m.taglineFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  bCtx.fillText('Build circuits in 3D. Code with real blocks.', width / 2, m.taglineY);

  bCtx.shadowBlur = 8;
  bCtx.font = `600 ${m.detailFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const detailCopy = isMobile
    ? 'Uno · Nano · ESP32 · Blockly to C++ · Browser Flash'
    : 'Arduino Uno, Nano & ESP32  ·  Visual Blockly to C++  ·  Flash from browser';
  bCtx.fillText(detailCopy, width / 2, m.detailY);

  bCtx.restore();

  return m;
}

export function FallingBlocklyHero({
  authBusy,
  onSignInWithGoogle,
  onEnterGuestMode,
  onOpenCircuitLab,
}: FallingBlocklyHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spritesRef = useRef<BlockSpriteTexture[]>([]);
  const blocksRef = useRef<AnimatedPileBlock[]>([]);
  const revealTimeRef = useRef<number>(2.4);
  const elapsedRef = useRef(0);
  const dropSeedRef = useRef(1);
  const pointerRef = useRef({ active: false, x: 0, y: 0 });
  const ctaRevealedRef = useRef(Boolean(prefersReducedMotion));

  const [spritesReady, setSpritesReady] = useState(false);
  const [ctaRevealed, setCtaRevealed] = useState(Boolean(prefersReducedMotion));
  const [ctaTopPx, setCtaTopPx] = useState<number | null>(null);

  const resetDrop = useCallback(() => {
    const section = sectionRef.current;
    if (!section || spritesRef.current.length === 0) return;
    const rect = section.getBoundingClientRect();
    dropSeedRef.current += 1;
    elapsedRef.current = 0;
    ctaRevealedRef.current = false;
    setCtaRevealed(false);
    const built = buildChoreographedSandPile(
      spritesRef.current,
      rect.width,
      rect.height,
      dropSeedRef.current,
    );
    blocksRef.current = built.blocks;
    revealTimeRef.current = built.revealTime;
    const metrics = getHeroTextMetrics(rect.width, rect.height);
    setCtaTopPx(metrics.ctaTopY);
  }, []);

  // Extract genuine Blockly Zelos textures once on mount
  useEffect(() => {
    let cancelled = false;
    void extractAuthenticBlocklyTextures().then((textures) => {
      if (cancelled) return;
      spritesRef.current = textures;
      setSpritesReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Run smooth 60fps choreographed sand-pile animation + settled-only cream text reveal
  useEffect(() => {
    if (!spritesReady) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas');
    }
    const offscreen = offscreenCanvasRef.current;
    const bCtx = offscreen.getContext('2d');
    if (!bCtx) return;

    let width = section.clientWidth || 1280;
    let height = section.clientHeight || 680;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = (rebuildDeck = false) => {
      const nextW = section.clientWidth || 1280;
      const nextH = section.clientHeight || 680;
      if (!rebuildDeck && Math.abs(nextW - width) < 24 && Math.abs(nextH - height) < 24) {
        return;
      }
      width = nextW;
      height = nextH;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      offscreen.width = Math.round(width * dpr);
      offscreen.height = Math.round(height * dpr);

      const built = buildChoreographedSandPile(
        spritesRef.current,
        width,
        height,
        dropSeedRef.current,
      );
      blocksRef.current = built.blocks;
      revealTimeRef.current = built.revealTime;
      const metrics = getHeroTextMetrics(width, height);
      setCtaTopPx(metrics.ctaTopY);
    };

    resize(true);
    elapsedRef.current = prefersReducedMotion ? 10 : 0;
    ctaRevealedRef.current = Boolean(prefersReducedMotion);
    setCtaRevealed(Boolean(prefersReducedMotion));

    const drawBlock = (
      targetCtx: CanvasRenderingContext2D,
      b: AnimatedPileBlock,
      x: number,
      y: number,
      angle: number,
    ) => {
      targetCtx.save();
      targetCtx.translate(x, y);
      targetCtx.rotate(angle);
      targetCtx.shadowColor = 'rgba(15, 23, 42, 0.24)';
      targetCtx.shadowBlur = 9;
      targetCtx.shadowOffsetX = 0;
      targetCtx.shadowOffsetY = 3;
      targetCtx.drawImage(b.sprite.img, -b.w / 2, -b.h / 2, b.w, b.h);
      targetCtx.restore();
    };

    const drawFrame = (elapsed: number, dt: number) => {
      const ptr = pointerRef.current;
      // Exponential ease factor — 100% monotonic, zero oscillation, zero twitching!
      const easeAlpha = 1 - Math.exp(-8.5 * dt);

      const settledDraws: Array<{ b: AnimatedPileBlock; x: number; y: number; angle: number }> = [];
      const fallingDraws: Array<{ b: AnimatedPileBlock; x: number; y: number; angle: number }> = [];

      for (const b of blocksRef.current) {
        const isSettled = elapsed >= b.spawnDelay + b.fallDuration + 0.18;

        // Smooth position-based hover micro-repulsion on settled blocks only
        let goalX = 0;
        let goalY = 0;
        let goalAngle = 0;

        if (isSettled && ptr.active) {
          const dx = b.targetX - ptr.x;
          const dy = b.targetY - ptr.y;
          const distSq = dx * dx + dy * dy;
          const radius = 135;
          if (distSq < radius * radius && distSq > 4) {
            const dist = Math.sqrt(distSq);
            const t = 1 - dist / radius;
            // Smoothstep cubic falloff for silky zero-jerk edge entry
            const smooth = t * t * (3 - 2 * t);
            goalX = (dx / dist) * 11 * smooth;
            goalY = (dy / dist) * 8 * smooth;
            goalAngle = (dx / radius) * 0.055 * smooth;
          }
        }

        b.nudgeX += (goalX - b.nudgeX) * easeAlpha;
        b.nudgeY += (goalY - b.nudgeY) * easeAlpha;
        b.nudgeAngle += (goalAngle - b.nudgeAngle) * easeAlpha;

        // Snap sub-0.02px residuals cleanly to 0 so stationary blocks are pixel-still
        if (Math.abs(b.nudgeX) < 0.02 && goalX === 0) b.nudgeX = 0;
        if (Math.abs(b.nudgeY) < 0.02 && goalY === 0) b.nudgeY = 0;
        if (Math.abs(b.nudgeAngle) < 0.0005 && goalAngle === 0) b.nudgeAngle = 0;

        const pose = evaluateBlockPose(b, elapsed);
        if (!pose.visible) continue;

        if (pose.landed) {
          settledDraws.push({ b, x: pose.x, y: pose.y, angle: pose.angle });
        } else {
          fallingDraws.push({ b, x: pose.x, y: pose.y, angle: pose.angle });
        }
      }

      // Pass 1: Draw ONLY settled/landed blocks onto offscreen buffer
      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bCtx.clearRect(0, 0, width, height);
      for (const item of settledDraws) {
        drawBlock(bCtx, item.b, item.x, item.y, item.angle);
      }

      // Pass 2: Stamp #FAF6EE cream title & details ONLY onto the settled mound
      if (settledDraws.length > 0) {
        paintKnockoutHeroTextOnSettledPile(bCtx, width, height);
      }

      // Pass 3: Present settled pile (+ revealed cream typography) onto main canvas
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(offscreen, 0, 0);

      // Pass 4: Draw mid-air falling blocks cleanly ON TOP (zero text flashed while falling!)
      if (fallingDraws.length > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const item of fallingDraws) {
          drawBlock(ctx, item.b, item.x, item.y, item.angle);
        }
      }
    };

    if (prefersReducedMotion) {
      drawFrame(10, 0.016);
      setCtaRevealed(true);
      const onResizeReduced = () => {
        resize(false);
        drawFrame(10, 0.016);
      };
      window.addEventListener('resize', onResizeReduced);
      return () => window.removeEventListener('resize', onResizeReduced);
    }

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.004, (now - last) / 1000));
      last = now;
      elapsedRef.current += dt;

      drawFrame(elapsedRef.current, dt);

      if (!ctaRevealedRef.current && elapsedRef.current >= revealTimeRef.current) {
        ctaRevealedRef.current = true;
        setCtaRevealed(true);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    const onResize = () => {
      resize(false);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [spritesReady, prefersReducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion) return;
    const section = sectionRef.current;
    if (!section) return;
    const rect = section.getBoundingClientRect();
    pointerRef.current = {
      active: true,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  return (
    <section
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="TinkerBlocks Interactive Hero"
      className="relative w-full h-[calc(100vh-4rem)] min-h-[580px] max-h-[840px] bg-transparent overflow-hidden"
    >
      {/* Accessible Semantic Text (visually rendered via canvas knockout on the settled pile) */}
      <div className="sr-only">
        <h1>TinkerBlocks</h1>
        <p>
          Build circuits in 3D. Code with real blocks. Arduino Uno, Nano &amp; ESP32, visual
          Blockly to C++, and flash directly from your browser.
        </p>
      </div>

      {/* Full-Bleed Choreographed Falling Blockly Sand-Pile + Settled Cream Knockout Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 z-10 pointer-events-none"
      />

      {/* Soft Ground Mist dissolving the bottom edge seamlessly into the unbroken cream dot grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 z-15 bg-gradient-to-b from-transparent via-[#FAF6EE]/55 to-[#FAF6EE]"
      />

      {/* Action Buttons: Fade in smoothly once the rising Blockly mound reaches the hero title */}
      <div
        style={ctaTopPx !== null ? { top: `${ctaTopPx}px` } : { bottom: '12%' }}
        className={`absolute left-1/2 -translate-x-1/2 z-20 w-full max-w-2xl px-4 flex flex-wrap items-center justify-center gap-3 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          ctaRevealed
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onOpenCircuitLab}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]"
        >
          <Box className="w-4 h-4" />
          <span>Open 3D Circuit Lab</span>
        </button>

        <button
          type="button"
          onClick={() => onEnterGuestMode()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#005F6B] hover:bg-[#004A54] text-white text-sm font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]"
        >
          <Code2 className="w-4 h-4 text-[#7DD3FC]" />
          <span>Start Coding Free</span>
        </button>

        <button
          type="button"
          onClick={() => void onSignInWithGoogle()}
          disabled={authBusy}
          className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-[#FAF6EE] text-xs sm:text-sm font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogIn className="w-4 h-4 text-[#38BDF8]" />
          <span>{authBusy ? 'Signing in...' : 'Sign in to Sync'}</span>
        </button>
      </div>

      {/* Quiet Bottom-Right Replay Button */}
      {!prefersReducedMotion && (
        <div
          className={`absolute bottom-5 right-5 z-20 transition-opacity duration-500 ${
            ctaRevealed ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={resetDrop}
            title="Replay falling blocks animation"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF6EE]/95 hover:bg-white border border-[#D8CEBC] text-[11px] font-semibold text-[#1E293B] shadow-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#005F6B]" />
            <span>Replay Drop</span>
          </button>
        </div>
      )}
    </section>
  );
}
