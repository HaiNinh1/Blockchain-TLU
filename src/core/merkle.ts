/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · CẤU TRÚC DỮ LIỆU]  merkle.ts — Cây Merkle
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Gộp N giao dịch thành ĐÚNG MỘT hash gọi là "Merkle root".
   • Ai gọi file này?  core/block.ts (lúc tạo block và lúc kiểm tra block)
   • File này gọi ai?  core/hash.ts

   💡 Ý TƯỞNG: băm từng cặp, lên dần từng tầng như giải đấu loại trực tiếp:

        gốc (Merkle root)        ← đặt vào block header, được validator ký
             /        \
        H(1+2)        H(3+4)
        /    \        /    \
      H(tx1) H(tx2) H(tx3) H(tx4)   ← hash của từng giao dịch

   ⇒ Chỉ cần sửa 1 chữ số trong tx3, hash tx3 đổi → H(3+4) đổi → gốc đổi
     → block hash đổi → mọi chữ ký của validator lập tức vô hiệu. Không giấu được.

   ⇒ Lợi ích thứ hai: muốn chứng minh "tx3 nằm trong block" chỉ cần đưa
     H(tx4) và H(1+2) — 2 hash thay vì cả block. Đây là nền tảng của ví nhẹ.
   ═══════════════════════════════════════════════════════════════════════════ */
import { sha256 } from './hash.js';

/** Hash quy ước cho block rỗng (không có giao dịch nào) */
export const EMPTY_MERKLE_ROOT = sha256('');

/**
 * Tính Merkle root từ danh sách hash giao dịch.
 * Nếu một tầng có số node LẺ thì nhân đôi node cuối (cách làm của Bitcoin).
 */
export function merkleRoot(txHashes: string[]): string {
  if (txHashes.length === 0) return EMPTY_MERKLE_ROOT;

  let tang = [...txHashes]; // tầng lá: hash của từng giao dịch

  // Lặp cho tới khi tầng chỉ còn 1 node duy nhất — đó là gốc
  while (tang.length > 1) {
    const tangTren: string[] = [];
    for (let i = 0; i < tang.length; i += 2) {
      const trai = tang[i];
      const phai = i + 1 < tang.length ? tang[i + 1] : trai; // lẻ → nhân đôi node cuối
      tangTren.push(sha256(trai + phai));                     // băm cặp → node tầng trên
    }
    tang = tangTren;
  }
  return tang[0];
}

/**
 * Tạo "bằng chứng Merkle" cho giao dịch thứ `index`:
 * danh sách các hash anh em cần thiết để tự tính ngược lên gốc.
 */
export function merkleProof(txHashes: string[], index: number): { hash: string; position: 'left' | 'right' }[] {
  const bangChung: { hash: string; position: 'left' | 'right' }[] = [];
  let tang = [...txHashes];
  let viTri = index;

  while (tang.length > 1) {
    const tangTren: string[] = [];
    for (let i = 0; i < tang.length; i += 2) {
      const trai = tang[i];
      const phai = i + 1 < tang.length ? tang[i + 1] : trai;

      // Nếu giao dịch ta quan tâm nằm ở cặp này → ghi lại hash của bên kia
      if (i === viTri || i + 1 === viTri) {
        bangChung.push(viTri === i ? { hash: phai, position: 'right' } : { hash: trai, position: 'left' });
        viTri = tangTren.length; // vị trí mới ở tầng trên
      }
      tangTren.push(sha256(trai + phai));
    }
    tang = tangTren;
  }
  return bangChung;
}

/** Kiểm tra bằng chứng Merkle: từ hash giao dịch có tính ra đúng gốc không? */
export function verifyMerkleProof(
  txHash: string,
  proof: { hash: string; position: 'left' | 'right' }[],
  root: string,
): boolean {
  let hienTai = txHash;
  for (const buoc of proof) {
    hienTai = buoc.position === 'right' ? sha256(hienTai + buoc.hash) : sha256(buoc.hash + hienTai);
  }
  return hienTai === root;
}
