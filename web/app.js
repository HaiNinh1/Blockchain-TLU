/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · GIAO DIỆN]  Giao diện web của node — bảng điều khiển + ví ký giao dịch trong trình duyệt
   ───────────────────────────────────────────────────────────────────────────
   • Đọc dữ liệu qua REST API của chính node đã phục vụ trang này.
   • Nhận khối mới theo thời gian thực qua /events (Server-Sent Events).
   • Ví: giải mã file khoá bằng WebCrypto (PBKDF2-SHA256 + AES-256-GCM), ký
     giao dịch bằng Ed25519 NGAY TRONG TRÌNH DUYỆT rồi mới gửi lên node — giống
     hệt định dạng mà src/ledger/transaction.ts tạo ra.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Tiện ích chung ─────────────────────────────────────────────────────── */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const TOKEN = new URLSearchParams(location.search).get('token') || localStorage.getItem('apiToken') || '';
if (TOKEN) localStorage.setItem('apiToken', TOKEN);

/** Thoát ký tự HTML — mọi dữ liệu lấy từ chuỗi (tên, nội dung chuyển tiền…) đều đi qua đây */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = (h, n = 10) => (h ? `${String(h).slice(0, n)}…` : '–');
const time = (t) => new Date(t).toLocaleTimeString('vi-VN');
const dateTime = (t) => new Date(t).toLocaleString('vi-VN');

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}), ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 404) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}

let toastTimer;
function toast(msg, error = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast${error ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 5000);
}

/* ── Số tiền: số nguyên ở đơn vị nhỏ nhất, dùng BigInt (không dùng số thực) ── */
function formatUnits(amount, decimals) {
  const s = BigInt(amount).toString().padStart(decimals + 1, '0');
  const int = s.slice(0, s.length - decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals ? `${int}.${s.slice(s.length - decimals)}` : int;
}
function parseUnits(human, decimals) {
  const v = String(human).trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(v)) throw new Error(`Số tiền không hợp lệ: ${human}`);
  const [i, f = ''] = v.split('.');
  if (f.length > decimals) throw new Error(`Tối đa ${decimals} chữ số thập phân`);
  const out = (BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0')).toString();
  if (out === '0') throw new Error('Số tiền phải lớn hơn 0');
  return out;
}

/* ── Dữ liệu dùng chung (thành viên, đồng tiền) ──────────────────────────── */
const cache = { status: null, members: [], currencies: [], validators: null };
const ccy = (code) => cache.currencies.find((c) => c.code === code);
const fmt = (amount, code) => `${formatUnits(amount, ccy(code)?.decimals ?? 0)} ${code}`;
const memberLabel = (address) => cache.members.find((m) => m.address === address)?.id || short(address, 12);
const ROLE = { central_bank: 'NHTW', bank: 'Ngân hàng' };

async function loadShared() {
  const [status, m, c, v] = await Promise.all([api('/status'), api('/members'), api('/currencies'), api('/validators')]);
  cache.status = status;
  cache.members = m.members;
  cache.currencies = c.currencies;
  cache.validators = v;
  $('#chainId').textContent = status.chainId;
  $('#selfNode').textContent = status.nodeId;
  const role = $('#selfRole');
  role.textContent = status.role === 'validator' ? 'validator' : status.role === 'observer' ? 'quan sát' : status.role;
  role.className = `tag ${status.role === 'validator' ? 'ok' : 'gray'}`;
  fillSelects();
}

function fillSelects() {
  const memberOpts = cache.members.map((m) => `<option value="${esc(m.address)}">${esc(m.id)} — ${esc(m.name)}${m.frozen ? ' (đóng băng)' : ''}</option>`).join('');
  for (const s of $$('.memberSelect, #lookupFrom, #histMember')) {
    const keep = s.value;
    s.innerHTML = memberOpts;
    if (keep) s.value = keep;
  }
  const ccyOpts = cache.currencies.map((c) => `<option value="${esc(c.code)}">${esc(c.code)}</option>`).join('');
  for (const s of $$('.currencySelect')) {
    const keep = s.value;
    s.innerHTML = ccyOpts;
    if (keep) s.value = keep;
  }
}

/** Mô tả giao dịch bằng tiếng Việt */
function describeTx(t) {
  const p = t.payload;
  switch (t.type) {
    case 'transfer': return `${esc(memberLabel(t.from))} → ${esc(memberLabel(p.to))} <b>${esc(fmt(p.amount, p.currency))}</b> <span class="muted">[${esc(p.paymentId)}]${p.reference ? ' ' + esc(p.reference) : ''}</span>`;
    case 'mint': return `${esc(memberLabel(t.from))} phát hành <b>${esc(fmt(p.amount, p.currency))}</b> cho ${esc(memberLabel(p.to))}`;
    case 'burn': return `${esc(memberLabel(t.from))} thu hồi <b>${esc(fmt(p.amount, p.currency))}</b>`;
    case 'swap_offer': return `${esc(memberLabel(t.from))} chào đổi <b>${esc(fmt(p.give.amount, p.give.currency))}</b> ⇄ <b>${esc(fmt(p.receive.amount, p.receive.currency))}</b> với ${esc(memberLabel(p.counterparty))}`;
    case 'swap_accept': return `${esc(memberLabel(t.from))} chấp nhận lệnh chào ${esc(short(p.offerId))}`;
    case 'swap_cancel': return `${esc(memberLabel(t.from))} huỷ lệnh chào ${esc(short(p.offerId))}`;
    case 'gov_propose': return `${esc(validatorLabel(t.from))} đề xuất: ${describeAction(p.action)}`;
    case 'gov_approve': return `${esc(validatorLabel(t.from))} đồng ý đề xuất ${esc(short(p.proposalId))}`;
    default: return esc(t.type);
  }
}
function validatorLabel(address) {
  return cache.validators?.validators.find((v) => v.address === address)?.id || memberLabel(address);
}
function describeAction(a) {
  switch (a.type) {
    case 'set_frozen': return `${a.frozen ? 'đóng băng' : 'gỡ đóng băng'} <b>${esc(memberLabel(a.address))}</b>${a.reason ? ` (${esc(a.reason)})` : ''}`;
    case 'add_member': return `kết nạp <b>${esc(a.member.id)}</b> — ${esc(a.member.name)}`;
    case 'add_currency': return `thêm đồng tiền <b>${esc(a.currency.code)}</b> do ${esc(memberLabel(a.currency.issuer))} phát hành`;
    case 'add_validator': return `thêm validator <b>${esc(a.validator.id)}</b> (${esc(a.validator.name)})`;
    case 'remove_validator': return `bỏ validator <b>${esc(a.id)}</b>`;
    case 'add_observer': return `thêm node quan sát <b>${esc(a.observer.id)}</b>`;
    case 'remove_observer': return `bỏ node quan sát <b>${esc(a.id)}</b>`;
    default: return esc(JSON.stringify(a));
  }
}
const TX_NAME = { transfer: 'Chuyển tiền', mint: 'Phát hành', burn: 'Thu hồi', swap_offer: 'Chào đổi', swap_accept: 'Chấp nhận đổi', swap_cancel: 'Huỷ chào', gov_propose: 'Đề xuất QT', gov_approve: 'Đồng ý QT' };
const txRow = (f) => `<tr><td>#${f.height}</td><td><span class="tag gray">${esc(TX_NAME[f.tx.type] || f.tx.type)}</span></td><td>${describeTx(f.tx)}</td><td class="mono"><a href="#" data-tx="${esc(f.tx.hash)}">${esc(short(f.tx.hash))}</a></td></tr>`;

/* ═════════════════════════════════════════════════════════════════════════
   TỔNG QUAN
   ═════════════════════════════════════════════════════════════════════════ */
async function renderOverview() {
  const [net, cs, blocks, txs, mp] = await Promise.all([api('/network'), api('/consensus'), api('/blocks?limit=8'), api('/txs?limit=12'), api('/mempool')]);
  const vIds = new Set((cache.validators?.validators || []).map((v) => v.id));
  const validators = net.nodes.filter((n) => vIds.has(n.id));
  $('#kHeight').textContent = blocks.height;
  $('#kOnline').textContent = `${validators.filter((n) => n.online).length}/${vIds.size}`;
  $('#kQuorum').textContent = `${cs.quorum}/${cs.validatorCount}`;
  $('#kMempool').textContent = mp.size;

  $('#nodes').innerHTML = net.nodes
    .map((n) => {
      const v = cache.validators?.validators.find((x) => x.id === n.id);
      const observer = !vIds.has(n.id);
      return `<div class="node ${n.online ? 'online' : 'offline'}">
        <div class="id">${esc(n.id)} ${n.id === net.self ? '<span class="tag">node này</span>' : ''}</div>
        <div class="meta">${esc(v?.name || (observer ? 'node quan sát' : ''))}</div>
        <div class="meta">${n.online ? `chiều cao <b>${n.height}</b> · ${esc(short(n.latestHash, 8))}` : '<b>mất kết nối</b>'}</div>
      </div>`;
    })
    .join('');

  renderConsensus(cs);

  $('#recentBlocks').innerHTML = blocks.blocks
    .map((b) => `<tr><td>#${b.height}</td><td class="mono">${esc(short(b.hash))}</td><td>${b.txCount}</td><td>${esc(b.proposer || '–')}</td><td>${b.round}</td><td>${b.commitVotes}</td><td>${time(b.timestamp)}</td></tr>`)
    .join('');
  $('#recentTxs').innerHTML = txs.txs.map(txRow).join('') || '<tr><td colspan="4" class="muted">Chưa có giao dịch.</td></tr>';
  $('#history').innerHTML = cs.history
    .slice(-30)
    .reverse()
    .map((e) => `<div><span class="muted">${time(e.at)} #${e.height}/v${e.round}</span> <span class="ev">${esc(e.event)}</span> ${esc(e.message)}</div>`)
    .join('');
}

function renderConsensus(cs) {
  if (!cs.isValidator) {
    $('#consensus').innerHTML = `<p class="muted">Node này là <b>node quan sát</b>: không bỏ phiếu, chỉ nhận và tự kiểm chứng khối đã chốt. Đang ở chiều cao ${cs.height - 1}.</p>`;
    return;
  }
  const ids = (cache.validators?.validators || []).map((v) => v.id);
  const cell = (list, id) => {
    const v = list.find((x) => x.validator === id);
    if (!v) return '<div class="vote">–</div>';
    return v.blockHash === 'NIL' ? '<div class="vote nil">NIL</div>' : `<div class="vote yes">${esc(v.blockHash.slice(0, 6))}</div>`;
  };
  const STEP = { propose: 'chờ đề xuất', prevote: 'bỏ phiếu sơ bộ', precommit: 'bỏ phiếu chốt', commit: 'đang chốt' };
  $('#consensus').innerHTML = `
    <div class="cs-line">
      <span>Khối <b>#${cs.height}</b></span><span>Vòng <b>${cs.round}</b></span>
      <span>Bước <b>${esc(STEP[cs.step] || cs.step)}</b></span>
      <span>Leader <b>${esc(cs.leader)}</b>${cs.isLeader ? ' <span class="tag">node này</span>' : ''}</span>
      <span>Khoá ${cs.lockedRound >= 0 ? `<span class="tag warn">vòng ${cs.lockedRound} · ${esc(cs.lockedBlock)}</span>` : '<span class="tag gray">không</span>'}</span>
    </div>
    <div class="muted small" style="margin-top:6px">${cs.proposal ? `Đề xuất: khối ${esc(cs.proposal.blockHash)} của ${esc(cs.proposal.proposer)}, ${cs.proposal.txCount} giao dịch${cs.proposal.polRound >= 0 ? `, đề xuất lại từ vòng ${cs.proposal.polRound}` : ''}` : 'Chưa có đề xuất ở vòng này (mạng rảnh thì không tạo khối rỗng).'}</div>
    <div class="votes" style="--n:${ids.length}">
      <div></div>${ids.map((id) => `<div class="head">${esc(id)}</div>`).join('')}
      <div class="lbl">Prevote</div>${ids.map((id) => cell(cs.prevotes, id)).join('')}
      <div class="lbl">Precommit</div>${ids.map((id) => cell(cs.precommits, id)).join('')}
    </div>
    <div class="muted small" style="margin-top:10px">Đã chốt ${cs.stats.blocksCommitted} khối · đổi leader ${cs.stats.viewChanges} lần · phát hiện ký đôi ${cs.stats.equivocations}</div>`;
}

/* ═════════════════════════════════════════════════════════════════════════
   THÀNH VIÊN / ĐỒNG TIỀN / HOÁN ĐỔI / QUẢN TRỊ
   ═════════════════════════════════════════════════════════════════════════ */
async function renderMembers() {
  await loadShared();
  $('#membersBody').innerHTML = cache.members
    .map((m) => {
      const bal = Object.entries(m.balances).map(([c, a]) => `<div class="mono">${esc(fmt(a, c))}</div>`).join('') || '<span class="muted">—</span>';
      return `<tr><td><b>${esc(m.id)}</b><div class="mono small muted">${esc(short(m.address, 14))}</div></td><td>${esc(m.name)}</td><td>${ROLE[m.role] || esc(m.role)}</td><td>${esc(m.country)}</td><td>${bal}</td><td>${m.frozen ? '<span class="tag bad">đóng băng</span>' : '<span class="tag ok">hoạt động</span>'}</td></tr>`;
    })
    .join('');
  const v = cache.validators;
  $('#validatorsBody').innerHTML =
    v.validators.map((x) => `<tr><td><b>${esc(x.id)}</b></td><td>${esc(x.name)}</td><td>${esc(x.country)}</td><td><span class="tag ok">validator</span></td><td class="mono small">${esc(short(x.publicKey, 20))}</td></tr>`).join('') +
    v.observers.map((x) => `<tr><td><b>${esc(x.id)}</b></td><td>${esc(x.name)}</td><td>–</td><td><span class="tag gray">quan sát</span></td><td class="mono small">${esc(short(x.publicKey, 20))}</td></tr>`).join('');
}

async function renderCurrencies() {
  await loadShared();
  $('#currenciesBody').innerHTML = cache.currencies
    .map((c) => `<tr><td><b>${esc(c.code)}</b></td><td>${esc(c.name)}</td><td>${esc(memberLabel(c.issuer))}</td><td>${c.decimals}</td><td class="num mono">${esc(formatUnits(c.totalSupply, c.decimals))}</td><td class="num mono">${esc(formatUnits(c.escrowed, c.decimals))}</td></tr>`)
    .join('');
}

async function renderOffers() {
  await loadShared();
  const { offers } = await api('/offers');
  $('#offersBody').innerHTML =
    offers
      .map((o) => `<tr><td class="mono">${esc(short(o.id))}</td><td>${esc(memberLabel(o.maker))}: <b>${esc(fmt(o.give.amount, o.give.currency))}</b></td><td>⇄</td><td>${esc(memberLabel(o.counterparty))}: <b>${esc(fmt(o.receive.amount, o.receive.currency))}</b></td><td>${dateTime(o.expiresAt)}${o.expiresAt < Date.now() ? ' <span class="tag bad">hết hạn</span>' : ''}</td></tr>`)
      .join('') || '<tr><td colspan="5" class="muted">Không có lệnh chào nào đang mở.</td></tr>';
}

async function renderGovernance() {
  await loadShared();
  const { quorum, proposals } = await api('/proposals');
  $('#proposalsBody').innerHTML =
    proposals
      .map((p) => `<tr><td class="mono">${esc(short(p.id))}</td><td>${describeAction(p.action)}</td><td>${esc(validatorLabel(p.proposer))}</td><td>${p.approvals.map(esc).join(', ')} <span class="tag ${p.approvals.length >= quorum ? 'ok' : 'warn'}">${p.approvals.length}/${quorum}</span></td></tr>`)
      .join('') || '<tr><td colspan="4" class="muted">Không có đề xuất nào đang chờ.</td></tr>';
}

/* ═════════════════════════════════════════════════════════════════════════
   KHỐI
   ═════════════════════════════════════════════════════════════════════════ */
let blocksBefore = null;
let selectedBlock = null;
async function renderBlocks() {
  await loadShared();
  const q = blocksBefore ? `&before=${blocksBefore}` : '';
  const r = await api(`/blocks?limit=20${q}`);
  $('#blocksBody').innerHTML = r.blocks
    .map((b) => `<tr data-height="${b.height}" class="${b.height === selectedBlock ? 'selected' : ''}"><td>#${b.height}</td><td class="mono">${esc(short(b.hash, 14))}</td><td>${b.txCount}</td><td>${esc(b.proposer || 'genesis')}</td><td>${b.round}</td></tr>`)
    .join('');
  $('#olderBlocks').disabled = !r.blocks.length || r.blocks[r.blocks.length - 1].height === 0;
  $('#olderBlocks').onclick = () => {
    blocksBefore = r.blocks[r.blocks.length - 1].height;
    renderBlocks();
  };
  $('#newestBlocks').onclick = () => {
    blocksBefore = null;
    renderBlocks();
  };
}
async function showBlock(height) {
  selectedBlock = height;
  $$('#blocksBody tr').forEach((tr) => tr.classList.toggle('selected', Number(tr.dataset.height) === height));
  const b = await api(`/blocks/${height}`);
  const h = b.header;
  $('#blockDetail').innerHTML = `
    <div class="kv">
      <div class="k">Chiều cao</div><div class="v"><b>#${h.height}</b> (vòng ${h.round})</div>
      <div class="k">Hash</div><div class="v mono">${esc(b.hash)}</div>
      <div class="k">Khối trước</div><div class="v mono">${esc(h.prevHash)}</div>
      <div class="k">Thời điểm</div><div class="v">${dateTime(h.timestamp)}</div>
      <div class="k">Leader</div><div class="v">${esc(h.proposer || 'genesis')}</div>
      <div class="k">Gốc Merkle</div><div class="v mono">${esc(h.txRoot)}</div>
      <div class="k">stateRoot</div><div class="v mono">${esc(h.stateRoot)}</div>
      <div class="k">validatorsHash</div><div class="v mono">${esc(h.validatorsHash)}</div>
      <div class="k">Chữ ký leader</div><div class="v mono small">${esc(short(b.proposerSignature, 40))}</div>
    </div>
    <h3>Bằng chứng đồng thuận: ${b.commitVotes.length} chữ ký precommit</h3>
    <div>${b.commitVotes.map((v) => `<span class="tag ok" title="${esc(v.signature)}">${esc(v.validatorId)} · vòng ${v.round}</span>`).join(' ') || '<span class="muted">Khối genesis không cần phiếu.</span>'}</div>
    <h3>${b.transactions.length} giao dịch</h3>
    ${b.transactions.map((t) => `<div class="txcard"><span class="tag gray">${esc(TX_NAME[t.type] || t.type)}</span> ${describeTx(t)}<div class="mono small muted">${esc(t.hash)} · nonce ${t.nonce}</div></div>`).join('')}`;
}

/* ═════════════════════════════════════════════════════════════════════════
   TRA CỨU
   ═════════════════════════════════════════════════════════════════════════ */
async function lookupTx(hash) {
  const r = await api(`/txs/${encodeURIComponent(hash.trim())}`);
  const out = $('#lookupTxResult');
  if (r.status === 'committed') {
    out.innerHTML = `<div class="msg ok">Đã chốt trong khối #${r.height} lúc ${dateTime(r.timestamp)}. Bằng chứng Merkle ${r.proofValid ? 'HỢP LỆ' : 'SAI'} (${r.proof.length} bước băm tới gốc ${esc(short(r.txRoot))}).</div>
      <div class="txcard"><span class="tag gray">${esc(TX_NAME[r.tx.type] || r.tx.type)}</span> ${describeTx(r.tx)}<div class="mono small muted">${esc(r.tx.hash)}</div></div>`;
  } else if (r.status === 'pending') out.innerHTML = '<div class="msg">Đang chờ trong hàng đợi, chưa vào khối.</div>';
  else if (r.status === 'rejected') out.innerHTML = `<div class="msg error">Bị loại: ${esc(r.reason)}</div>`;
  else out.innerHTML = '<div class="msg error">Không tìm thấy giao dịch này.</div>';
}

/* ═════════════════════════════════════════════════════════════════════════
   KIỂM TOÁN
   ═════════════════════════════════════════════════════════════════════════ */
async function verify() {
  const out = $('#verifyResult');
  out.className = 'msg';
  out.textContent = 'Đang phát lại toàn bộ chuỗi…';
  const r = await api('/verify');
  out.className = `msg ${r.valid ? 'ok' : 'error'}`;
  out.textContent = r.valid ? `✔ Chuỗi HỢP LỆ — đã kiểm tra lại ${r.checkedBlocks} khối từ genesis.` : `✖ PHÁT HIỆN DỮ LIỆU BỊ SỬA: ${r.error}`;
}

/* ═════════════════════════════════════════════════════════════════════════
   VÍ — giải mã khoá và ký giao dịch trong trình duyệt
   ═════════════════════════════════════════════════════════════════════════ */
const enc = new TextEncoder();
const hexToBytes = (hex) => new Uint8Array(hex.match(/../g).map((b) => parseInt(b, 16)));
const bytesToHex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const PKCS8_PREFIX = '302e020100300506032b657004220420';

/** JSON chuẩn hoá — PHẢI giống hệt canonicalize() ở src/core/hash.ts */
function canonicalize(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(',')}]`;
  return `{${Object.keys(v)
    .filter((k) => v[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalize(v[k])}`)
    .join(',')}}`;
}
const sha256Hex = async (s) => bytesToHex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));

let wallet = null; // { label, address, publicKey, signKey (CryptoKey, không trích xuất được) }

async function cryptoSupported() {
  if (!window.isSecureContext || !crypto?.subtle) return false;
  try {
    await crypto.subtle.importKey('pkcs8', hexToBytes(PKCS8_PREFIX + '00'.repeat(32)), { name: 'Ed25519' }, false, ['sign']);
    return true;
  } catch {
    return false;
  }
}

async function unlock(file, password) {
  let seed;
  if (file.kind === 'plain') seed = file.privateKey;
  else if (file.kind === 'encrypted') {
    if (!password) throw new Error('File ví được mã hoá — cần mật khẩu');
    const c = file.crypto;
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(c.salt), iterations: c.iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    try {
      seed = bytesToHex(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(c.iv) }, aes, hexToBytes(c.ciphertext)));
    } catch {
      throw new Error('Sai mật khẩu hoặc file khoá đã bị sửa');
    }
  } else throw new Error('Không phải file khoá hợp lệ');
  const signKey = await crypto.subtle.importKey('pkcs8', hexToBytes(PKCS8_PREFIX + seed), { name: 'Ed25519' }, false, ['sign']);
  // Kiểm tra khoá khớp địa chỉ: ký thử rồi xác minh bằng khoá công khai trong file
  const pub = await crypto.subtle.importKey('raw', hexToBytes(file.publicKey), { name: 'Ed25519' }, false, ['verify']);
  const probe = enc.encode('probe');
  if (!(await crypto.subtle.verify('Ed25519', pub, await crypto.subtle.sign('Ed25519', signKey, probe), probe))) throw new Error('Khoá bí mật không khớp khoá công khai');
  const address = '0x' + (await sha256Hex(hexToBytes(file.publicKey))).slice(0, 40);
  if (address !== file.address) throw new Error('Địa chỉ trong file không khớp khoá');
  return { label: file.label, address, publicKey: file.publicKey, signKey };
}

/** Tạo giao dịch đã ký — cùng định dạng với createTransaction() ở src/ledger/transaction.ts */
async function signTx(type, payload) {
  const acc = await api(`/accounts/${wallet.address}`);
  const body = { chainId: cache.status.chainId, type, from: wallet.address, nonce: acc.nextNonce, timestamp: Date.now(), payload, publicKey: wallet.publicKey };
  const signBytes = canonicalize(body);
  const signature = bytesToHex(await crypto.subtle.sign('Ed25519', wallet.signKey, enc.encode(signBytes)));
  return { ...body, signature, hash: await sha256Hex(signBytes) };
}

async function sendTx(type, payload, btn) {
  if (btn) btn.disabled = true;
  try {
    const tx = await signTx(type, payload);
    const r = await api('/tx', { method: 'POST', body: JSON.stringify(tx) });
    if (!r.ok) throw new Error(r.error);
    logSent(`→ ${TX_NAME[type]} ${short(tx.hash)} đã ký và gửi (nonce ${tx.nonce}), chờ chốt…`);
    const start = Date.now();
    for (;;) {
      await new Promise((res) => setTimeout(res, 400));
      const s = await api(`/txs/${tx.hash}`);
      if (s.status === 'committed') {
        logSent(`✔ ${TX_NAME[type]} ${short(tx.hash)} đã chốt trong khối #${s.height} sau ${((Date.now() - start) / 1000).toFixed(1)} giây`);
        toast(`Đã chốt trong khối #${s.height}`);
        break;
      }
      if (s.status === 'rejected') throw new Error(`Bị loại: ${s.reason}`);
      if (Date.now() - start > 30000) {
        logSent(`… ${short(tx.hash)} chưa chốt sau 30 giây (mạng có đủ validator trực tuyến không?)`);
        break;
      }
    }
    await renderWallet();
    return tx;
  } catch (e) {
    logSent(`✖ ${e.message}`);
    toast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
function logSent(line) {
  const div = document.createElement('div');
  div.textContent = `${time(Date.now())}  ${line}`;
  $('#sentLog').prepend(div);
}

async function renderWallet() {
  $('#walletLocked').classList.toggle('hidden', !!wallet);
  $('#walletOpen').classList.toggle('hidden', !wallet);
  if (!wallet) return;
  await loadShared();
  const [acc, { offers }, gov] = await Promise.all([api(`/accounts/${wallet.address}`), api('/offers'), api('/proposals')]);
  const member = acc.member;
  const validator = cache.validators.validators.find((v) => v.address === wallet.address);
  $('#wName').textContent = member ? `${member.id} — ${member.name}` : validator ? `Validator ${validator.id} — ${validator.name}` : wallet.label || 'Ví';
  $('#wAddress').textContent = wallet.address;
  $('#wRole').textContent = member ? `${ROLE[member.role]} · ${member.country}${member.frozen ? ' · ĐANG BỊ ĐÓNG BĂNG' : ''} · nonce ${acc.nonce}` : validator ? 'Khoá node validator: có quyền đề xuất và biểu quyết quản trị' : 'Địa chỉ này chưa là thành viên';
  $('#wBalances').innerHTML = Object.entries(acc.balances).map(([c, a]) => `<div class="bal"><div class="c">${esc(c)}</div><div class="v">${esc(formatUnits(a, ccy(c)?.decimals ?? 0))}</div></div>`).join('') || '<span class="muted">Chưa có số dư.</span>';

  // Không cho chọn chính mình làm người nhận / đối tác
  for (const sel of $$('#fTransfer select[name=to], #fSwap select[name=counterparty]')) {
    sel.querySelector(`option[value="${wallet.address}"]`)?.remove();
  }
  $('#cardTransfer').classList.toggle('hidden', !member);
  $('#cardSwap').classList.toggle('hidden', !member || member.role !== 'bank');
  const issued = cache.currencies.find((c) => c.issuer === wallet.address);
  $('#cardIssuer').classList.toggle('hidden', !issued);
  if (issued) $('#issuerCcy').textContent = issued.code;
  $('#cardGov').classList.toggle('hidden', !validator);

  const mine = offers.filter((o) => o.maker === wallet.address || o.counterparty === wallet.address);
  $('#myOffers').innerHTML =
    mine
      .map((o) => {
        const iAmMaker = o.maker === wallet.address;
        const text = iAmMaker
          ? `Tôi trả <b>${esc(fmt(o.give.amount, o.give.currency))}</b> (đang khoá), nhận <b>${esc(fmt(o.receive.amount, o.receive.currency))}</b> từ ${esc(memberLabel(o.counterparty))}`
          : `${esc(memberLabel(o.maker))} trả tôi <b>${esc(fmt(o.give.amount, o.give.currency))}</b>, đổi lấy <b>${esc(fmt(o.receive.amount, o.receive.currency))}</b> của tôi`;
        const btns = `${!iAmMaker && o.expiresAt > Date.now() ? `<button class="btn primary small" data-accept="${esc(o.id)}">Chấp nhận</button> ` : ''}<button class="btn small" data-cancel="${esc(o.id)}">${iAmMaker ? 'Huỷ, lấy lại tiền' : 'Từ chối'}</button>`;
        return `<tr><td class="mono">${esc(short(o.id))}</td><td>${text}</td><td>${dateTime(o.expiresAt)}</td><td>${btns}</td></tr>`;
      })
      .join('') || '<tr><td colspan="4" class="muted">Không có lệnh chào nào liên quan.</td></tr>';

  if (validator) {
    const pending = gov.proposals.filter((p) => !p.approvals.includes(validator.id));
    $('#govPending').innerHTML = pending.length
      ? pending.map((p) => `<div class="txcard">${describeAction(p.action)} <span class="tag warn">${p.approvals.length}/${gov.quorum}</span> <button class="btn primary small" data-approve="${esc(p.id)}">Đồng ý</button></div>`).join('')
      : '<span class="muted">Không có đề xuất nào chờ bạn.</span>';
  }
}

function bindWallet() {
  $('#unlockForm').onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('#unlockMsg');
    const btn = $('#unlockBtn');
    btn.disabled = true;
    msg.className = 'msg';
    msg.textContent = 'Đang giải mã (PBKDF2 600.000 vòng, mất khoảng 1 giây)…';
    try {
      const file = JSON.parse(await $('#keyFile').files[0].text());
      wallet = await unlock(file, $('#keyPassword').value);
      $('#keyPassword').value = '';
      msg.textContent = '';
      await renderWallet();
    } catch (err) {
      msg.className = 'msg error';
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
  $('#lockBtn').onclick = () => {
    wallet = null;
    $('#unlockForm').reset();
    renderWallet();
  };

  const form = (id, handler) => {
    $(id).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        await handler(f, e.target.querySelector('button'));
      } catch (err) {
        toast(err.message, true);
      }
    };
  };
  form('#fTransfer', (f, btn) =>
    sendTx('transfer', { to: f.to, currency: f.currency, amount: parseUnits(f.amount, ccy(f.currency).decimals), paymentId: f.paymentId.trim() || `PAY-${Date.now().toString(36).toUpperCase()}`, reference: f.reference }, btn),
  );
  form('#fSwap', (f, btn) =>
    sendTx(
      'swap_offer',
      {
        counterparty: f.counterparty,
        give: { currency: f.giveCurrency, amount: parseUnits(f.giveAmount, ccy(f.giveCurrency).decimals) },
        receive: { currency: f.receiveCurrency, amount: parseUnits(f.receiveAmount, ccy(f.receiveCurrency).decimals) },
        expiresAt: Date.now() + Math.max(1, Number(f.minutes) || 10) * 60_000,
      },
      btn,
    ),
  );
  form('#fMint', (f, btn) => {
    const c = cache.currencies.find((x) => x.issuer === wallet.address);
    return sendTx('mint', { to: f.to, currency: c.code, amount: parseUnits(f.amount, c.decimals), reference: f.reference }, btn);
  });
  form('#fBurn', (f, btn) => {
    const c = cache.currencies.find((x) => x.issuer === wallet.address);
    return sendTx('burn', { currency: c.code, amount: parseUnits(f.amount, c.decimals), reference: '' }, btn);
  });
  form('#fGov', (f, btn) => sendTx('gov_propose', { action: { type: 'set_frozen', address: f.member, frozen: f.kind === 'freeze', reason: f.reason } }, btn));

  $('#tab-wallet').addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.accept) sendTx('swap_accept', { offerId: t.dataset.accept }, t);
    if (t.dataset.cancel) sendTx('swap_cancel', { offerId: t.dataset.cancel }, t);
    if (t.dataset.approve) sendTx('gov_approve', { proposalId: t.dataset.approve }, t);
  });
}

/* ═════════════════════════════════════════════════════════════════════════
   ĐIỀU HƯỚNG, CẬP NHẬT THỜI GIAN THỰC
   ═════════════════════════════════════════════════════════════════════════ */
const RENDER = { overview: renderOverview, members: renderMembers, currencies: renderCurrencies, offers: renderOffers, governance: renderGovernance, blocks: renderBlocks, wallet: renderWallet, lookup: loadShared, audit: async () => {} };
let current = 'overview';

async function refresh() {
  try {
    await RENDER[current]?.();
  } catch (e) {
    console.error(e);
  }
}

function switchTab(name) {
  current = name;
  $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${name}`));
  location.hash = name;
  refresh();
}

function connectEvents() {
  const es = new EventSource(`/events${TOKEN ? `?token=${encodeURIComponent(TOKEN)}` : ''}`);
  es.addEventListener('hello', () => {
    $('#liveDot').className = 'dot on';
    $('#liveText').textContent = 'trực tuyến';
  });
  es.addEventListener('block', (e) => {
    const b = JSON.parse(e.data);
    $('#liveText').textContent = `khối #${b.height} lúc ${time(b.timestamp)}`;
    if (current !== 'wallet' && current !== 'lookup' && current !== 'audit') refresh();
    else if (current === 'wallet' && wallet) renderWallet().catch(() => {});
  });
  es.onerror = () => {
    $('#liveDot').className = 'dot off';
    $('#liveText').textContent = 'mất kết nối tới node — đang thử lại…';
  };
}

async function init() {
  $$('#tabs button').forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
  $('#blocksBody').onclick = (e) => {
    const tr = e.target.closest('tr');
    if (tr) showBlock(Number(tr.dataset.height));
  };
  document.body.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-tx]');
    if (!a) return;
    e.preventDefault();
    switchTab('lookup');
    $('#lookupHash').value = a.dataset.tx;
    lookupTx(a.dataset.tx);
  });
  $('#lookupTx').onsubmit = (e) => {
    e.preventDefault();
    lookupTx($('#lookupHash').value).catch((err) => toast(err.message, true));
  };
  $('#lookupPay').onsubmit = async (e) => {
    e.preventDefault();
    const r = await api(`/payments/${$('#lookupFrom').value}/${encodeURIComponent($('#lookupPid').value.trim())}`);
    $('#lookupPayResult').innerHTML =
      r.status === 'committed'
        ? `<div class="msg ok">Đã thanh toán: khối #${r.height}, lúc ${dateTime(r.timestamp)}, giao dịch <a href="#" data-tx="${esc(r.hash)}" class="mono">${esc(short(r.hash))}</a>.</div>`
        : r.status === 'pending'
          ? '<div class="msg">Đang chờ chốt.</div>'
          : '<div class="msg error">Chưa có lệnh thanh toán này trên chuỗi.</div>';
  };
  $('#lookupHist').onsubmit = async (e) => {
    e.preventDefault();
    const r = await api(`/txs?address=${$('#histMember').value}&limit=100`);
    $('#histBody').innerHTML = r.txs.map(txRow).join('') || '<tr><td colspan="4" class="muted">Chưa có giao dịch.</td></tr>';
  };
  $('#verifyBtn').onclick = () => verify().catch((err) => toast(err.message, true));
  $('#tamperForm').onsubmit = async (e) => {
    e.preventDefault();
    const out = $('#tamperResult');
    try {
      const r = await api(`/demo/tamper/${$('#tamperHeight').value}`, { method: 'POST' });
      if (r.error) throw new Error(r.error === 'Không có đường dẫn này' ? 'Node này không bật chế độ demo (api.enableDemo)' : r.error);
      out.className = 'msg error';
      out.textContent = `⚠ ${r.note}`;
    } catch (err) {
      out.className = 'msg error';
      out.textContent = err.message;
    }
  };
  bindWallet();
  if (!(await cryptoSupported())) {
    $('#cryptoWarn').classList.remove('hidden');
    $('#unlockBtn').disabled = true;
  }

  try {
    await loadShared();
  } catch (e) {
    toast(`Không đọc được dữ liệu từ node: ${e.message}`, true);
  }
  connectEvents();
  const start = location.hash.slice(1);
  switchTab(RENDER[start] ? start : 'overview');
  // Trạng thái đồng thuận thay đổi liên tục giữa các khối → làm mới định kỳ khi đang xem Tổng quan
  setInterval(() => current === 'overview' && !document.hidden && refresh(), 1500);
}

init();
