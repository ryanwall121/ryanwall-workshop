// Minimal .ico writer. Modern .ico files can hold PNG images directly, so the file is
// a 6-byte header, a 16-byte directory entry per image, then the PNG bytes back to back.
// Spec: https://learn.microsoft.com/en-us/previous-versions/ms997538(v=msdn.10)

/** @param {{size:number, data:Uint8Array}[]} images */
export function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 means 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1); // height
    e.writeUInt8(0, 2); // palette colors
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // color planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => Buffer.from(i.data))]);
}

/** Read the directory back out of an .ico file. Used by the tests. */
export function readIco(buf) {
  const count = buf.readUInt16LE(4);
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = 6 + 16 * i;
    const size = buf.readUInt8(at) || 256;
    const length = buf.readUInt32LE(at + 8);
    const offset = buf.readUInt32LE(at + 12);
    out.push({ size, length, offset, data: buf.subarray(offset, offset + length) });
  }
  return { type: buf.readUInt16LE(2), count, images: out };
}
