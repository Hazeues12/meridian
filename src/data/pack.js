// Tiny binary container: "MPK1" | u32 headerLen | header JSON | 8-byte aligned raw arrays.
const TYPES = { Float32Array, Float64Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Uint8Array, Int8Array };

export function writePack(header, arrays) {
  const meta = [];
  let off = 0;
  for (const [name, arr] of Object.entries(arrays)) {
    const type = arr.constructor.name;
    if (!TYPES[type]) throw new Error('unsupported type ' + type);
    meta.push({ name, type, len: arr.length, off });
    off += Math.ceil(arr.byteLength / 8) * 8;
  }
  const hjson = new TextEncoder().encode(JSON.stringify({ ...header, __arrays: meta }));
  const hlen = Math.ceil(hjson.length / 8) * 8;
  const out = new Uint8Array(8 + hlen + off);
  out.set([0x4d, 0x50, 0x4b, 0x31], 0); // MPK1
  new DataView(out.buffer).setUint32(4, hlen, true);
  out.set(hjson, 8);
  let i = 0;
  for (const arr of Object.values(arrays)) {
    out.set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), 8 + hlen + meta[i++].off);
  }
  return out;
}

export function readPack(bytes) {
  const u8 = new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); // aligned copy
  if (u8[0] !== 0x4d || u8[1] !== 0x50 || u8[2] !== 0x4b || u8[3] !== 0x31) throw new Error('not a pack');
  const hlen = new DataView(u8.buffer).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hlen)).replace(/\0+$/, ''));
  const base = 8 + hlen;
  const arrays = {};
  for (const m of header.__arrays) arrays[m.name] = new TYPES[m.type](u8.buffer, base + m.off, m.len);
  delete header.__arrays;
  return { header, arrays };
}

/** Decompress zlib-deflated bytes (DecompressionStream exists in browsers and Node 18+). */
export async function inflate(bytes) {
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function bytesFromBase64(s){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
 const bin=atob(s),out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return out;
}
