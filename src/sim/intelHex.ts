/**
 * Intel HEX Parser & Generator for ATmega328P Flash (32 KB = 16,384 16-bit words)
 */

export const FLASH_SIZE_BYTES = 32768;

export function parseIntelHex(hex: string): { flash: Uint16Array; byteCount: number } {
  const bytes = new Uint8Array(FLASH_SIZE_BYTES);
  let maxByte = 0;

  const lines = hex.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || !line.startsWith(':')) continue;

    const len = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const type = parseInt(line.slice(7, 9), 16);

    if (Number.isNaN(len) || Number.isNaN(addr) || Number.isNaN(type)) {
      throw new Error(`Invalid Intel HEX record: ${line}`);
    }

    if (type === 0x01) break; // EOF
    if (type === 0x00) {
      for (let i = 0; i < len; i++) {
        const b = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
        if (addr + i < FLASH_SIZE_BYTES) {
          bytes[addr + i] = b;
          if (addr + i + 1 > maxByte) maxByte = addr + i + 1;
        }
      }
    }
  }

  const flash = new Uint16Array(bytes.buffer);
  return { flash, byteCount: maxByte };
}

export function generateIntelHex(words: Uint16Array, usedWords: number): string {
  const byteCount = usedWords * 2;
  const bytes = new Uint8Array(words.buffer, 0, byteCount);
  const lines: string[] = [];

  for (let addr = 0; addr < byteCount; addr += 16) {
    const chunkLen = Math.min(16, byteCount - addr);
    let sum = chunkLen + ((addr >> 8) & 0xff) + (addr & 0xff) + 0x00;
    let dataHex = '';
    for (let i = 0; i < chunkLen; i++) {
      const b = bytes[addr + i];
      sum += b;
      dataHex += b.toString(16).toUpperCase().padStart(2, '0');
    }
    const checksum = (~sum + 1) & 0xff;
    lines.push(
      `:${chunkLen.toString(16).toUpperCase().padStart(2, '0')}` +
        `${addr.toString(16).toUpperCase().padStart(4, '0')}00` +
        `${dataHex}${checksum.toString(16).toUpperCase().padStart(2, '0')}`,
    );
  }
  lines.push(':00000001FF');
  return lines.join('\n');
}
