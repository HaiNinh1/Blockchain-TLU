/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · GIAO DIỆN]  Giao diện web của node — bảng điều khiển + ví ký giao dịch trong trình duyệt
   ───────────────────────────────────────────────────────────────────────────
   • Đọc dữ liệu qua REST API của chính node đã phục vụ trang này.
   • Nhận khối mới theo thời gian thực qua /events (Server-Sent Events).
   • Ví: giải mã file khoá bằng WebCrypto (PBKDF2-SHA256 + AES-256-GCM), ký
     giao dịch bằng Ed25519 NGAY TRONG TRÌNH DUYỆT rồi mới gửi lên node — giống
     hệt định dạng mà src/ledger/transaction.ts tạo ra.

   MỤC LỤC (theo thứ tự trong file)
     1. Tiện ích chung      $, esc, api, toast, đổi số tiền
     2. Dữ liệu dùng chung  cache, loadShared, tên thành viên / validator
     3. Mô tả giao dịch     describeTx, describeAction, txRow
     4. Tổng quan           renderOverview, renderConsensus
     5. Các bảng            renderMembers, renderCurrencies, renderOffers, renderGovernance
     6. Khối                renderBlocks, showBlock
     7. Tra cứu             lookupTx, lookupPayment, lookupHistory
     8. Kiểm toán           verify, tamperBlock
     9. Ví                  unlock, sendTx (gọi signTx để ký), renderWallet, bindWallet
    10. Điều hướng          switchTab, connectEvents, init (chạy đầu tiên khi mở trang)

   QUY ƯỚC: hàm render… ghi vào trang; hàm …Row / …Card / …Tag / …Html chỉ trả về chuỗi HTML.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ═════════════════════════════════════════════════════════════════════════
   1. TIỆN ÍCH CHUNG
   ═════════════════════════════════════════════════════════════════════════ */
// Viết tắt cho hai lệnh dùng nhiều nhất: $ tìm MỘT phần tử, $$ tìm TẤT CẢ (trả về mảng).
// Cách chỉ phần tử giống CSS: '#id', '.class'. Đây là hàm tự viết, không phải thư viện jQuery.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Token API: lấy từ ?token=… trên địa chỉ, rồi nhớ lại để lần sau không phải gõ
const TOKEN = new URLSearchParams(location.search).get('token') || localStorage.getItem('apiToken') || '';
if (TOKEN) localStorage.setItem('apiToken', TOKEN);

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Thoát ký tự HTML — mọi dữ liệu dạng chuỗi (tên, nội dung chuyển tiền…) đều qua đây trước khi ghép vào HTML.
 * Vì sao: nội dung chuyển tiền do người khác nhập. Nếu họ gõ <img onerror=…> mà ta ghép thẳng vào trang,
 * trình duyệt sẽ CHẠY đoạn mã đó (tấn công XSS) và có thể lợi dụng ví đang mở. Qua esc() nó chỉ còn là chữ.
 */
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

/** Rút gọn hash / địa chỉ dài cho vừa ô trong bảng */
const short = (text, length = 10) => (text ? `${String(text).slice(0, length)}…` : '–');
const time = (timestamp) => new Date(timestamp).toLocaleTimeString('vi-VN');
const dateTime = (timestamp) => new Date(timestamp).toLocaleString('vi-VN');

/** Gọi REST API của node. 404 không coi là lỗi: "không tìm thấy" là câu trả lời hợp lệ khi tra cứu */
async function api(path, options = {}) {
  const headers = { 'content-type': 'application/json' };
  if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;

  const response = await fetch(path, { ...options, headers: { ...headers, ...options.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok && response.status !== 404) throw new Error(body.error || `HTTP ${response.status}`);
  return body;
}

let toastTimer;
/** Hiện thông báo nhỏ ở góc màn hình trong 5 giây */
function toast(message, isError = false) {
  const box = $('#toast');
  box.textContent = message;
  box.className = `toast${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), 5000);
}

/** Dòng chữ thay cho bảng rỗng (text là chữ viết sẵn trong file này nên không cần esc) */
const emptyRow = (columns, text) => `<tr><td colspan="${columns}" class="muted">${text}</td></tr>`;

/* ── Số tiền: số nguyên ở đơn vị nhỏ nhất, dùng BigInt (không dùng số thực) ── */

/** Số nguyên → chữ cho người đọc. Vd ('123456', 2) → '1,234.56' */
function formatUnits(amount, decimals) {
  // Thêm số 0 ở đầu để số nhỏ vẫn có phần nguyên: '5' → '005' → '0.05'
  const digits = BigInt(amount).toString().padStart(decimals + 1, '0');
  const splitAt = digits.length - decimals;
  const integerPart = digits.slice(0, splitAt).replace(/\B(?=(\d{3})+(?!\d))/g, ','); // dấu phẩy ngăn hàng nghìn
  return decimals ? `${integerPart}.${digits.slice(splitAt)}` : integerPart;
}

/** Chữ người dùng gõ → số nguyên. Vd ('1,234.5', 2) → '123450' */
function parseUnits(human, decimals) {
  const text = String(human).trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`Số tiền không hợp lệ: ${human}`);

  const [integerPart, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new Error(`Tối đa ${decimals} chữ số thập phân`);

  const paddedFraction = fraction.padEnd(decimals, '0');
  const units = BigInt(integerPart) * 10n ** BigInt(decimals) + BigInt(paddedFraction || '0');
  if (units === 0n) throw new Error('Số tiền phải lớn hơn 0');
  return units.toString();
}

/* ═════════════════════════════════════════════════════════════════════════
   2. DỮ LIỆU DÙNG CHUNG (thành viên, đồng tiền, validator)
   ═════════════════════════════════════════════════════════════════════════ */
// Giữ lại bản mới nhất để đổi địa chỉ 0x… thành tên mà không phải hỏi node từng lần
const cache = { status: null, members: [], currencies: [], validators: null };

const ROLE = { central_bank: 'NHTW', bank: 'Ngân hàng' };

const ccy = (code) => cache.currencies.find((currency) => currency.code === code);
const fmt = (amount, code) => `${formatUnits(amount, ccy(code)?.decimals ?? 0)} ${code}`;
const validatorList = () => cache.validators?.validators || [];

/** Địa chỉ → mã thành viên; không phải thành viên thì hiện địa chỉ rút gọn */
function memberLabel(address) {
  const member = cache.members.find((candidate) => candidate.address === address);
  return member?.id || short(address, 12);
}
function validatorLabel(address) {
  const validator = validatorList().find((candidate) => candidate.address === address);
  return validator?.id || memberLabel(address);
}

/** Tải dữ liệu dùng chung và cập nhật thanh tiêu đề */
async function loadShared() {
  // Promise.all: gửi 4 yêu cầu cùng lúc rồi chờ đủ cả 4 — nhanh hơn gọi lần lượt
  const [status, membersReply, currenciesReply, validatorsReply] = await Promise.all([
    api('/status'),
    api('/members'),
    api('/currencies'),
    api('/validators'),
  ]);
  cache.status = status;
  cache.members = membersReply.members;
  cache.currencies = currenciesReply.currencies;
  cache.validators = validatorsReply;

  $('#chainId').textContent = status.chainId;
  $('#selfNode').textContent = status.nodeId;
  const roleTag = $('#selfRole');
  roleTag.textContent = status.role === 'observer' ? 'quan sát' : status.role;
  roleTag.className = `tag ${status.role === 'validator' ? 'ok' : 'gray'}`;
  fillSelects();
}

/** Đổ danh sách vào các ô chọn trong form */
function fillSelects() {
  const memberOptions = cache.members.map(memberOption).join('');
  for (const select of $$('.memberSelect, #lookupFrom, #histMember')) replaceOptions(select, memberOptions);

  const currencyOptions = cache.currencies.map(currencyOption).join('');
  for (const select of $$('.currencySelect')) replaceOptions(select, currencyOptions);
}

function memberOption(member) {
  const frozenNote = member.frozen ? ' (đóng băng)' : '';
  return `<option value="${esc(member.address)}">${esc(member.id)} — ${esc(member.name)}${frozenNote}</option>`;
}
function currencyOption(currency) {
  return `<option value="${esc(currency.code)}">${esc(currency.code)}</option>`;
}

/** Ghi lại innerHTML làm mất mục đang chọn → nhớ rồi chọn lại, để khối mới không phá form đang điền dở */
function replaceOptions(select, optionsHtml) {
  const selected = select.value;
  select.innerHTML = optionsHtml;
  if (selected) select.value = selected;
}

/* ═════════════════════════════════════════════════════════════════════════
   3. MÔ TẢ GIAO DỊCH BẰNG TIẾNG VIỆT
   Các hàm dưới trả về HTML nên mọi dữ liệu ghép vào đều phải qua esc().
   ═════════════════════════════════════════════════════════════════════════ */
const TX_NAME = {
  transfer: 'Chuyển tiền',
  mint: 'Phát hành',
  burn: 'Thu hồi',
  swap_offer: 'Chào đổi',
  swap_accept: 'Chấp nhận đổi',
  swap_cancel: 'Huỷ chào',
  gov_propose: 'Đề xuất QT',
  gov_approve: 'Đồng ý QT',
};

const txTypeTag = (tx) => `<span class="tag gray">${esc(TX_NAME[tx.type] || tx.type)}</span>`;

/** Số tiền in đậm. money là bất kỳ đối tượng nào có { amount, currency } */
const moneyHtml = (money) => `<b>${esc(fmt(money.amount, money.currency))}</b>`;

function describeTx(tx) {
  const payload = tx.payload;
  const sender = esc(memberLabel(tx.from));

  switch (tx.type) {
    case 'transfer': {
      const reference = payload.reference ? ' ' + esc(payload.reference) : '';
      const note = `<span class="muted">[${esc(payload.paymentId)}]${reference}</span>`;
      return `${sender} → ${esc(memberLabel(payload.to))} ${moneyHtml(payload)} ${note}`;
    }
    case 'mint':
      return `${sender} phát hành ${moneyHtml(payload)} cho ${esc(memberLabel(payload.to))}`;
    case 'burn':
      return `${sender} thu hồi ${moneyHtml(payload)}`;
    case 'swap_offer': {
      const bothSides = `${moneyHtml(payload.give)} ⇄ ${moneyHtml(payload.receive)}`;
      return `${sender} chào đổi ${bothSides} với ${esc(memberLabel(payload.counterparty))}`;
    }
    case 'swap_accept':
      return `${sender} chấp nhận lệnh chào ${esc(short(payload.offerId))}`;
    case 'swap_cancel':
      return `${sender} huỷ lệnh chào ${esc(short(payload.offerId))}`;
    case 'gov_propose':
      return `${esc(validatorLabel(tx.from))} đề xuất: ${describeAction(payload.action)}`;
    case 'gov_approve':
      return `${esc(validatorLabel(tx.from))} đồng ý đề xuất ${esc(short(payload.proposalId))}`;
    default:
      return esc(tx.type);
  }
}

/** Mô tả hành động quản trị nằm bên trong một đề xuất */
function describeAction(action) {
  switch (action.type) {
    case 'set_frozen': {
      const verb = action.frozen ? 'đóng băng' : 'gỡ đóng băng';
      const reason = action.reason ? ` (${esc(action.reason)})` : '';
      return `${verb} <b>${esc(memberLabel(action.address))}</b>${reason}`;
    }
    case 'add_member':
      return `kết nạp <b>${esc(action.member.id)}</b> — ${esc(action.member.name)}`;
    case 'add_currency': {
      const issuer = esc(memberLabel(action.currency.issuer));
      return `thêm đồng tiền <b>${esc(action.currency.code)}</b> do ${issuer} phát hành`;
    }
    case 'add_validator':
      return `thêm validator <b>${esc(action.validator.id)}</b> (${esc(action.validator.name)})`;
    case 'remove_validator':
      return `bỏ validator <b>${esc(action.id)}</b>`;
    case 'add_observer':
      return `thêm node quan sát <b>${esc(action.observer.id)}</b>`;
    case 'remove_observer':
      return `bỏ node quan sát <b>${esc(action.id)}</b>`;
    default:
      return esc(JSON.stringify(action));
  }
}

/** Một dòng trong bảng giao dịch. record có { height, tx } */
function txRow(record) {
  const { height, tx } = record;
  return `
    <tr>
      <td>#${height}</td>
      <td>${txTypeTag(tx)}</td>
      <td>${describeTx(tx)}</td>
      <td class="mono"><a href="#" data-tx="${esc(tx.hash)}">${esc(short(tx.hash))}</a></td>
    </tr>`;
}
const txRows = (records) => records.map(txRow).join('') || emptyRow(4, 'Chưa có giao dịch.');

/* ═════════════════════════════════════════════════════════════════════════
   4. TỔNG QUAN
   ═════════════════════════════════════════════════════════════════════════ */
async function renderOverview() {
  const [network, consensus, blocksReply, txsReply, mempool] = await Promise.all([
    api('/network'),
    api('/consensus'),
    api('/blocks?limit=8'),
    api('/txs?limit=12'),
    api('/mempool'),
  ]);
  const validatorIds = new Set(validatorList().map((validator) => validator.id));
  const onlineValidators = network.nodes.filter((node) => validatorIds.has(node.id) && node.online);

  $('#kHeight').textContent = blocksReply.height;
  $('#kOnline').textContent = `${onlineValidators.length}/${validatorIds.size}`;
  $('#kQuorum').textContent = `${consensus.quorum}/${consensus.validatorCount}`;
  $('#kMempool').textContent = mempool.size;

  $('#nodes').innerHTML = network.nodes.map((node) => nodeCard(node, network.self)).join('');
  renderConsensus(consensus);
  $('#recentBlocks').innerHTML = blocksReply.blocks.map(recentBlockRow).join('');
  $('#recentTxs').innerHTML = txRows(txsReply.txs);
  // 30 sự kiện cuối, mới nhất lên đầu
  $('#history').innerHTML = consensus.history.slice(-30).reverse().map(historyLine).join('');
}

function nodeCard(node, selfId) {
  // Không có trong danh sách validator thì là node quan sát
  const validator = validatorList().find((candidate) => candidate.id === node.id);
  const description = validator ? validator.name : 'node quan sát';
  const selfTag = node.id === selfId ? '<span class="tag">node này</span>' : '';
  const state = node.online
    ? `chiều cao <b>${node.height}</b> · ${esc(short(node.latestHash, 8))}`
    : '<b>mất kết nối</b>';
  return `
    <div class="node ${node.online ? 'online' : 'offline'}">
      <div class="id">${esc(node.id)} ${selfTag}</div>
      <div class="meta">${esc(description)}</div>
      <div class="meta">${state}</div>
    </div>`;
}

function recentBlockRow(block) {
  return `
    <tr>
      <td>#${block.height}</td>
      <td class="mono">${esc(short(block.hash))}</td>
      <td>${block.txCount}</td>
      <td>${esc(block.proposer || '–')}</td>
      <td>${block.round}</td>
      <td>${block.commitVotes}</td>
      <td>${time(block.timestamp)}</td>
    </tr>`;
}

/** Phải viết liền một dòng: style.css đặt white-space: pre-wrap cho .log div nên xuống dòng sẽ hiện ra màn hình */
function historyLine(entry) {
  const when = `<span class="muted">${time(entry.at)} #${entry.height}/v${entry.round}</span>`;
  return `<div>${when} <span class="ev">${esc(entry.event)}</span> ${esc(entry.message)}</div>`;
}

/* ── Khung "Đồng thuận đang diễn ra" ─────────────────────────────────────── */
const STEP_NAME = {
  propose: 'chờ đề xuất',
  prevote: 'bỏ phiếu sơ bộ',
  precommit: 'bỏ phiếu chốt',
  commit: 'đang chốt',
};

function renderConsensus(consensus) {
  if (!consensus.isValidator) {
    // consensus.height là khối ĐANG chờ, nên khối đã chốt gần nhất là height - 1
    $('#consensus').innerHTML = `
      <p class="muted">Node này là <b>node quan sát</b>: không bỏ phiếu, chỉ nhận và tự kiểm chứng khối đã chốt.
        Đang ở chiều cao ${consensus.height - 1}.</p>`;
    return;
  }
  const { stats } = consensus;
  $('#consensus').innerHTML = `
    ${consensusStateHtml(consensus)}
    <div class="muted small" style="margin-top:6px">${currentProposalHtml(consensus.proposal)}</div>
    ${voteGridHtml(consensus)}
    <div class="muted small" style="margin-top:10px">Đã chốt ${stats.blocksCommitted} khối
      · đổi leader ${stats.viewChanges} lần · phát hiện ký đôi ${stats.equivocations}</div>`;
}

function consensusStateHtml(consensus) {
  const selfTag = consensus.isLeader ? ' <span class="tag">node này</span>' : '';
  // lockedRound âm nghĩa là node chưa khoá vào khối nào
  const isLocked = consensus.lockedRound >= 0;
  const lockTag = isLocked
    ? `<span class="tag warn">vòng ${consensus.lockedRound} · ${esc(consensus.lockedBlock)}</span>`
    : '<span class="tag gray">không</span>';
  return `
    <div class="cs-line">
      <span>Khối <b>#${consensus.height}</b></span>
      <span>Vòng <b>${consensus.round}</b></span>
      <span>Bước <b>${esc(STEP_NAME[consensus.step] || consensus.step)}</b></span>
      <span>Leader <b>${esc(consensus.leader)}</b>${selfTag}</span>
      <span>Khoá ${lockTag}</span>
    </div>`;
}

function currentProposalHtml(proposal) {
  if (!proposal) return 'Chưa có đề xuất ở vòng này (mạng rảnh thì không tạo khối rỗng).';
  const block = `khối ${esc(proposal.blockHash)} của ${esc(proposal.proposer)}`;
  const repeated = proposal.polRound >= 0 ? `, đề xuất lại từ vòng ${proposal.polRound}` : '';
  return `Đề xuất: ${block}, ${proposal.txCount} giao dịch${repeated}`;
}

/** Bảng phiếu: mỗi cột một validator, hàng trên là prevote, hàng dưới là precommit */
function voteGridHtml(consensus) {
  const ids = validatorList().map((validator) => validator.id);
  const headCells = ids.map((id) => `<div class="head">${esc(id)}</div>`).join('');
  const prevoteCells = ids.map((id) => voteCellHtml(consensus.prevotes, id)).join('');
  const precommitCells = ids.map((id) => voteCellHtml(consensus.precommits, id)).join('');
  return `
    <div class="votes" style="--n:${ids.length}">
      <div></div>${headCells}
      <div class="lbl">Prevote</div>${prevoteCells}
      <div class="lbl">Precommit</div>${precommitCells}
    </div>`;
}

/** Một ô phiếu: "–" chưa bỏ phiếu, "NIL" phiếu trắng, còn lại là 6 ký tự đầu của hash được bầu */
function voteCellHtml(votes, validatorId) {
  const vote = votes.find((candidate) => candidate.validator === validatorId);
  if (!vote) return '<div class="vote">–</div>';
  if (vote.blockHash === 'NIL') return '<div class="vote nil">NIL</div>';
  return `<div class="vote yes">${esc(vote.blockHash.slice(0, 6))}</div>`;
}

/* ═════════════════════════════════════════════════════════════════════════
   5. CÁC BẢNG: THÀNH VIÊN / ĐỒNG TIỀN / HOÁN ĐỔI / QUẢN TRỊ
   ═════════════════════════════════════════════════════════════════════════ */
async function renderMembers() {
  await loadShared();
  $('#membersBody').innerHTML = cache.members.map(memberRow).join('');

  const { validators, observers } = cache.validators;
  $('#validatorsBody').innerHTML = validators.map(validatorRow).join('') + observers.map(observerRow).join('');
}

function memberRow(member) {
  const balances = Object.entries(member.balances)
    .map(([code, amount]) => `<div class="mono">${esc(fmt(amount, code))}</div>`)
    .join('');
  const stateTag = member.frozen
    ? '<span class="tag bad">đóng băng</span>'
    : '<span class="tag ok">hoạt động</span>';
  return `
    <tr>
      <td><b>${esc(member.id)}</b><div class="mono small muted">${esc(short(member.address, 14))}</div></td>
      <td>${esc(member.name)}</td>
      <td>${ROLE[member.role] || esc(member.role)}</td>
      <td>${esc(member.country)}</td>
      <td>${balances || '<span class="muted">—</span>'}</td>
      <td>${stateTag}</td>
    </tr>`;
}

function validatorRow(validator) {
  return `
    <tr>
      <td><b>${esc(validator.id)}</b></td>
      <td>${esc(validator.name)}</td>
      <td>${esc(validator.country)}</td>
      <td><span class="tag ok">validator</span></td>
      <td class="mono small">${esc(short(validator.publicKey, 20))}</td>
    </tr>`;
}

function observerRow(observer) {
  return `
    <tr>
      <td><b>${esc(observer.id)}</b></td>
      <td>${esc(observer.name)}</td>
      <td>–</td>
      <td><span class="tag gray">quan sát</span></td>
      <td class="mono small">${esc(short(observer.publicKey, 20))}</td>
    </tr>`;
}

async function renderCurrencies() {
  await loadShared();
  $('#currenciesBody').innerHTML = cache.currencies.map(currencyRow).join('');
}

function currencyRow(currency) {
  return `
    <tr>
      <td><b>${esc(currency.code)}</b></td>
      <td>${esc(currency.name)}</td>
      <td>${esc(memberLabel(currency.issuer))}</td>
      <td>${currency.decimals}</td>
      <td class="num mono">${esc(formatUnits(currency.totalSupply, currency.decimals))}</td>
      <td class="num mono">${esc(formatUnits(currency.escrowed, currency.decimals))}</td>
    </tr>`;
}

async function renderOffers() {
  await loadShared();
  const { offers } = await api('/offers');
  $('#offersBody').innerHTML = offers.map(offerRow).join('') || emptyRow(5, 'Không có lệnh chào nào đang mở.');
}

function offerRow(offer) {
  const expiredTag = offer.expiresAt < Date.now() ? ' <span class="tag bad">hết hạn</span>' : '';
  return `
    <tr>
      <td class="mono">${esc(short(offer.id))}</td>
      <td>${esc(memberLabel(offer.maker))}: ${moneyHtml(offer.give)}</td>
      <td>⇄</td>
      <td>${esc(memberLabel(offer.counterparty))}: ${moneyHtml(offer.receive)}</td>
      <td>${dateTime(offer.expiresAt)}${expiredTag}</td>
    </tr>`;
}

async function renderGovernance() {
  await loadShared();
  const { quorum, proposals } = await api('/proposals');
  const rows = proposals.map((proposal) => proposalRow(proposal, quorum)).join('');
  $('#proposalsBody').innerHTML = rows || emptyRow(4, 'Không có đề xuất nào đang chờ.');
}

function proposalRow(proposal, quorum) {
  const approvalCount = proposal.approvals.length;
  const approvers = proposal.approvals.map((validatorId) => esc(validatorId)).join(', ');
  const countTag = `<span class="tag ${approvalCount >= quorum ? 'ok' : 'warn'}">${approvalCount}/${quorum}</span>`;
  return `
    <tr>
      <td class="mono">${esc(short(proposal.id))}</td>
      <td>${describeAction(proposal.action)}</td>
      <td>${esc(validatorLabel(proposal.proposer))}</td>
      <td>${approvers} ${countTag}</td>
    </tr>`;
}

/* ═════════════════════════════════════════════════════════════════════════
   6. KHỐI
   ═════════════════════════════════════════════════════════════════════════ */
let blocksBefore = null; // null = trang mới nhất; có số = chỉ xem các khối thấp hơn số đó
let selectedBlock = null;

async function renderBlocks() {
  await loadShared();
  const beforeQuery = blocksBefore ? `&before=${blocksBefore}` : '';
  const { blocks } = await api(`/blocks?limit=20${beforeQuery}`);
  $('#blocksBody').innerHTML = blocks.map(blockRow).join('');

  // Danh sách xếp từ cao xuống thấp nên phần tử cuối là khối cũ nhất trên trang
  const oldestBlock = blocks[blocks.length - 1];
  $('#olderBlocks').disabled = !oldestBlock || oldestBlock.height === 0;
  $('#olderBlocks').onclick = () => {
    blocksBefore = oldestBlock.height;
    renderBlocks();
  };
  $('#newestBlocks').onclick = () => {
    blocksBefore = null;
    renderBlocks();
  };
}

function blockRow(block) {
  return `
    <tr data-height="${block.height}" class="${block.height === selectedBlock ? 'selected' : ''}">
      <td>#${block.height}</td>
      <td class="mono">${esc(short(block.hash, 14))}</td>
      <td>${block.txCount}</td>
      <td>${esc(block.proposer || 'genesis')}</td>
      <td>${block.round}</td>
    </tr>`;
}

async function showBlock(height) {
  selectedBlock = height;
  $$('#blocksBody tr').forEach((row) => row.classList.toggle('selected', Number(row.dataset.height) === height));

  const block = await api(`/blocks/${height}`);
  const voteTags = block.commitVotes.map(commitVoteTag).join(' ');
  $('#blockDetail').innerHTML = `
    ${blockHeaderHtml(block)}
    <h3>Bằng chứng đồng thuận: ${block.commitVotes.length} chữ ký precommit</h3>
    <div>${voteTags || '<span class="muted">Khối genesis không cần phiếu.</span>'}</div>
    <h3>${block.transactions.length} giao dịch</h3>
    ${block.transactions.map((tx) => txCard(tx, ` · nonce ${tx.nonce}`)).join('')}`;
}

function blockHeaderHtml(block) {
  const { header } = block;
  return `
    <div class="kv">
      <div class="k">Chiều cao</div><div class="v"><b>#${header.height}</b> (vòng ${header.round})</div>
      <div class="k">Hash</div><div class="v mono">${esc(block.hash)}</div>
      <div class="k">Khối trước</div><div class="v mono">${esc(header.prevHash)}</div>
      <div class="k">Thời điểm</div><div class="v">${dateTime(header.timestamp)}</div>
      <div class="k">Leader</div><div class="v">${esc(header.proposer || 'genesis')}</div>
      <div class="k">Gốc Merkle</div><div class="v mono">${esc(header.txRoot)}</div>
      <div class="k">stateRoot</div><div class="v mono">${esc(header.stateRoot)}</div>
      <div class="k">validatorsHash</div><div class="v mono">${esc(header.validatorsHash)}</div>
      <div class="k">Chữ ký leader</div><div class="v mono small">${esc(short(block.proposerSignature, 40))}</div>
    </div>`;
}

function commitVoteTag(vote) {
  return `<span class="tag ok" title="${esc(vote.signature)}">${esc(vote.validatorId)} · vòng ${vote.round}</span>`;
}

/** Khung chi tiết một giao dịch; extra là phần ghi thêm sau hash */
function txCard(tx, extra = '') {
  return `
    <div class="txcard">
      ${txTypeTag(tx)} ${describeTx(tx)}
      <div class="mono small muted">${esc(tx.hash)}${extra}</div>
    </div>`;
}

/* ═════════════════════════════════════════════════════════════════════════
   7. TRA CỨU
   ═════════════════════════════════════════════════════════════════════════ */
async function lookupTx(hash) {
  const result = await api(`/txs/${encodeURIComponent(hash.trim())}`);
  $('#lookupTxResult').innerHTML = lookupTxHtml(result);
}

function lookupTxHtml(result) {
  switch (result.status) {
    case 'committed':
      return committedTxHtml(result);
    case 'pending':
      return '<div class="msg">Đang chờ trong hàng đợi, chưa vào khối.</div>';
    case 'rejected':
      return `<div class="msg error">Bị loại: ${esc(result.reason)}</div>`;
    default:
      return '<div class="msg error">Không tìm thấy giao dịch này.</div>';
  }
}

function committedTxHtml(result) {
  const verdict = result.proofValid ? 'HỢP LỆ' : 'SAI';
  const proofSteps = `${result.proof.length} bước băm tới gốc ${esc(short(result.txRoot))}`;
  return `
    <div class="msg ok">Đã chốt trong khối #${result.height} lúc ${dateTime(result.timestamp)}.
      Bằng chứng Merkle ${verdict} (${proofSteps}).</div>
    ${txCard(result.tx)}`;
}

/** Đối soát: lệnh thanh toán này (người gửi + paymentId) đã chốt chưa? */
async function lookupPayment() {
  const sender = $('#lookupFrom').value;
  const paymentId = encodeURIComponent($('#lookupPid').value.trim());
  const result = await api(`/payments/${sender}/${paymentId}`);
  $('#lookupPayResult').innerHTML = lookupPaymentHtml(result);
}

function lookupPaymentHtml(result) {
  if (result.status === 'committed') {
    const link = `<a href="#" data-tx="${esc(result.hash)}" class="mono">${esc(short(result.hash))}</a>`;
    return `
      <div class="msg ok">Đã thanh toán: khối #${result.height}, lúc ${dateTime(result.timestamp)},
        giao dịch ${link}.</div>`;
  }
  if (result.status === 'pending') return '<div class="msg">Đang chờ chốt.</div>';
  return '<div class="msg error">Chưa có lệnh thanh toán này trên chuỗi.</div>';
}

async function lookupHistory() {
  const result = await api(`/txs?address=${$('#histMember').value}&limit=100`);
  $('#histBody').innerHTML = txRows(result.txs);
}

/* ═════════════════════════════════════════════════════════════════════════
   8. KIỂM TOÁN
   ═════════════════════════════════════════════════════════════════════════ */
async function verify() {
  const output = $('#verifyResult');
  output.className = 'msg';
  output.textContent = 'Đang phát lại toàn bộ chuỗi…';

  const result = await api('/verify');
  output.className = `msg ${result.valid ? 'ok' : 'error'}`;
  output.textContent = result.valid
    ? `✔ Chuỗi HỢP LỆ — đã kiểm tra lại ${result.checkedBlocks} khối từ genesis.`
    : `✖ PHÁT HIỆN DỮ LIỆU BỊ SỬA: ${result.error}`;
}

/** Trình diễn: nhờ node sửa trộm một khối trong dữ liệu của chính nó, để bấm kiểm toán thấy bị phát hiện */
async function tamperBlock() {
  const output = $('#tamperResult');
  try {
    const result = await api(`/demo/tamper/${$('#tamperHeight').value}`, { method: 'POST' });
    if (result.error) {
      // Node tắt chế độ demo thì không có đường dẫn này → đổi sang câu dễ hiểu hơn
      const demoIsOff = result.error === 'Không có đường dẫn này';
      throw new Error(demoIsOff ? 'Node này không bật chế độ demo (api.enableDemo)' : result.error);
    }
    output.className = 'msg error';
    output.textContent = `⚠ ${result.note}`;
  } catch (err) {
    output.className = 'msg error';
    output.textContent = err.message;
  }
}

/* ═════════════════════════════════════════════════════════════════════════
   9. VÍ — giải mã khoá và ký giao dịch trong trình duyệt
   ═════════════════════════════════════════════════════════════════════════ */
let wallet = null; // { label, address, publicKey, signKey (CryptoKey, không trích xuất được) }

/* ── 9a. Đổi định dạng và băm ────────────────────────────────────────────── */
const textEncoder = new TextEncoder();
const hexToBytes = (hex) => new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16)));
const bytesToHex = (bytes) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** JSON chuẩn hoá — PHẢI giống hệt canonicalize() ở src/core/hash.ts, lệch một ký tự là node báo sai chữ ký */
function canonicalize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  const fields = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`);
  return `{${fields.join(',')}}`;
}

/** Nhận chuỗi hoặc mảng byte */
async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? textEncoder.encode(data) : data;
  return bytesToHex(await crypto.subtle.digest('SHA-256', bytes));
}

/* ── 9b. Mở khoá ví ──────────────────────────────────────────────────────── */

// WebCrypto không nhận thẳng 32 byte khoá BÍ MẬT Ed25519 (khoá công khai thì nhận thẳng, dạng 'raw').
// Ta bọc khoá bí mật theo chuẩn PKCS#8; đây là phần đầu cố định của lớp bọc.
const PKCS8_PREFIX = '302e020100300506032b657004220420';

/** Tham số false = không cho trích xuất: từ đây JavaScript chỉ dùng khoá để ký, không đọc lại được khoá */
async function importSignKey(seed) {
  return crypto.subtle.importKey('pkcs8', hexToBytes(PKCS8_PREFIX + seed), { name: 'Ed25519' }, false, ['sign']);
}

/** Nạp thử một khoá giả để biết trình duyệt có hỗ trợ Ed25519 không */
async function cryptoSupported() {
  if (!window.isSecureContext || !crypto?.subtle) return false;
  try {
    await importSignKey('00'.repeat(32));
    return true;
  } catch {
    return false;
  }
}

/** Mở file khoá: lấy khoá bí mật → nạp vào WebCrypto → kiểm tra khoá khớp địa chỉ */
async function unlock(file, password) {
  const seed = await readSeed(file, password);
  const signKey = await importSignKey(seed);
  const address = await checkKeyMatchesFile(file, signKey);
  return { label: file.label, address, publicKey: file.publicKey, signKey };
}

/** seed là 32 byte khoá bí mật (dạng hex). Khoá node để nguyên (plain), file ví thì mã hoá bằng mật khẩu (encrypted) */
async function readSeed(file, password) {
  if (file.kind === 'plain') return file.privateKey;
  if (file.kind !== 'encrypted') throw new Error('Không phải file khoá hợp lệ');
  if (!password) throw new Error('File ví được mã hoá — cần mật khẩu');
  return decryptSeed(file.crypto, password);
}

async function decryptSeed(encrypted, password) {
  // PBKDF2 băm mật khẩu rất nhiều vòng để ra khoá AES: kẻ lấy trộm file ví dò từng mật khẩu sẽ rất chậm
  const passwordKey = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(encrypted.salt), iterations: encrypted.iterations },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  try {
    const algorithm = { name: 'AES-GCM', iv: hexToBytes(encrypted.iv) };
    return bytesToHex(await crypto.subtle.decrypt(algorithm, aesKey, hexToBytes(encrypted.ciphertext)));
  } catch {
    // AES-GCM tự phát hiện sai khoá hoặc dữ liệu bị sửa, nhưng không cho biết là trường hợp nào
    throw new Error('Sai mật khẩu hoặc file khoá đã bị sửa');
  }
}

/** Kiểm tra khoá bí mật, khoá công khai và địa chỉ trong file khớp nhau; trả về địa chỉ */
async function checkKeyMatchesFile(file, signKey) {
  const publicKeyBytes = hexToBytes(file.publicKey);
  const verifyKey = await crypto.subtle.importKey('raw', publicKeyBytes, { name: 'Ed25519' }, false, ['verify']);

  // signKey không đọc ra được để so, nên ký thử rồi xác minh bằng khoá công khai trong file
  const probe = textEncoder.encode('probe');
  const probeSignature = await crypto.subtle.sign('Ed25519', signKey, probe);
  const matches = await crypto.subtle.verify('Ed25519', verifyKey, probeSignature, probe);
  if (!matches) throw new Error('Khoá bí mật không khớp khoá công khai');

  const address = '0x' + (await sha256Hex(publicKeyBytes)).slice(0, 40);
  if (address !== file.address) throw new Error('Địa chỉ trong file không khớp khoá');
  return address;
}

/* ── 9c. Ký và gửi giao dịch ─────────────────────────────────────────────── */

/**
 * Tạo giao dịch đã ký — cùng định dạng với createTransaction() ở src/ledger/transaction.ts.
 * KHOÁ BÍ MẬT KHÔNG BAO GIỜ RỜI TRÌNH DUYỆT: node chỉ nhận nội dung, khoá công khai, chữ ký và hash.
 */
async function signTx(type, payload) {
  // ① Dựng nội dung. nonce là số thứ tự giao dịch của tài khoản, nhờ nó không ai gửi lại được giao dịch cũ
  const account = await api(`/accounts/${wallet.address}`);
  const body = {
    chainId: cache.status.chainId,
    type,
    from: wallet.address,
    nonce: account.nextNonce,
    timestamp: Date.now(),
    payload,
    publicKey: wallet.publicKey,
  };

  // ② Chuẩn hoá nội dung thành một chuỗi duy nhất rồi ký Ed25519 tại chỗ
  const signBytes = canonicalize(body);
  const signature = bytesToHex(await crypto.subtle.sign('Ed25519', wallet.signKey, textEncoder.encode(signBytes)));

  // ③ Gắn chữ ký và hash — đây là toàn bộ những gì sẽ gửi lên node
  return { ...body, signature, hash: await sha256Hex(signBytes) };
}

/** Ký, gửi lên node, chờ chốt rồi vẽ lại ví. Khoá nút bấm trong lúc chờ để không gửi hai lần */
async function sendTx(type, payload, button) {
  if (button) button.disabled = true;
  try {
    const tx = await signTx(type, payload);
    const reply = await api('/tx', { method: 'POST', body: JSON.stringify(tx) });
    if (!reply.ok) throw new Error(reply.error);
    logSent(`→ ${TX_NAME[type]} ${short(tx.hash)} đã ký và gửi (nonce ${tx.nonce}), chờ chốt…`);

    await waitForCommit(tx);
    await renderWallet();
    return tx;
  } catch (err) {
    logSent(`✖ ${err.message}`);
    toast(err.message, true);
  } finally {
    if (button) button.disabled = false;
  }
}

/** Node nhận giao dịch chưa có nghĩa là đã chốt → hỏi lại mỗi 0,4 giây tới khi có kết quả, quá 30 giây thì thôi */
async function waitForCommit(tx) {
  const start = Date.now();
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const result = await api(`/txs/${tx.hash}`);
    if (result.status === 'committed') {
      const seconds = ((Date.now() - start) / 1000).toFixed(1);
      logSent(`✔ ${TX_NAME[tx.type]} ${short(tx.hash)} đã chốt trong khối #${result.height} sau ${seconds} giây`);
      toast(`Đã chốt trong khối #${result.height}`);
      return;
    }
    if (result.status === 'rejected') throw new Error(`Bị loại: ${result.reason}`);
    if (Date.now() - start > 30000) {
      logSent(`… ${short(tx.hash)} chưa chốt sau 30 giây (mạng có đủ validator trực tuyến không?)`);
      return;
    }
  }
}

/** Ghi một dòng vào khung "Giao dịch vừa gửi". textContent luôn hiện nguyên văn nên không cần esc() */
function logSent(text) {
  const line = document.createElement('div');
  line.textContent = `${time(Date.now())}  ${text}`;
  $('#sentLog').prepend(line);
}

/* ── 9d. Vẽ màn hình ví ──────────────────────────────────────────────────── */
async function renderWallet() {
  $('#walletLocked').classList.toggle('hidden', !!wallet);
  $('#walletOpen').classList.toggle('hidden', !wallet);
  if (!wallet) return;

  await loadShared();
  const [account, { offers }, governance] = await Promise.all([
    api(`/accounts/${wallet.address}`),
    api('/offers'),
    api('/proposals'),
  ]);
  // Một màn hình dùng cho hai loại khoá: khoá thành viên (có member) và khoá node (có validator)
  const member = account.member;
  const validator = validatorList().find((candidate) => candidate.address === wallet.address);

  renderWalletHeader(account, validator);
  renderBalances(account.balances);
  removeSelfFromRecipients();
  showCardsForRole(member, validator);
  renderMyOffers(offers);
  if (validator) renderPendingProposals(governance, validator.id);
}

function renderWalletHeader(account, validator) {
  const { member } = account;
  let name = wallet.label || 'Ví';
  let role = 'Địa chỉ này chưa là thành viên';
  if (member) {
    const frozenNote = member.frozen ? ' · ĐANG BỊ ĐÓNG BĂNG' : '';
    name = `${member.id} — ${member.name}`;
    role = `${ROLE[member.role]} · ${member.country}${frozenNote} · nonce ${account.nonce}`;
  } else if (validator) {
    name = `Validator ${validator.id} — ${validator.name}`;
    role = 'Khoá node validator: có quyền đề xuất và biểu quyết quản trị';
  }
  $('#wName').textContent = name;
  $('#wAddress').textContent = wallet.address;
  $('#wRole').textContent = role;
}

function renderBalances(balances) {
  const cards = Object.entries(balances).map(([code, amount]) => balanceCard(code, amount)).join('');
  $('#wBalances').innerHTML = cards || '<span class="muted">Chưa có số dư.</span>';
}

function balanceCard(code, amount) {
  return `
    <div class="bal">
      <div class="c">${esc(code)}</div>
      <div class="v">${esc(formatUnits(amount, ccy(code)?.decimals ?? 0))}</div>
    </div>`;
}

/** Không cho chọn chính mình làm người nhận / đối tác */
function removeSelfFromRecipients() {
  for (const select of $$('#fTransfer select[name=to], #fSwap select[name=counterparty]')) {
    select.querySelector(`option[value="${wallet.address}"]`)?.remove();
  }
}

/** Đồng tiền do chính ví đang mở phát hành (không phát hành đồng nào thì là undefined) */
const myIssuedCurrency = () => cache.currencies.find((currency) => currency.issuer === wallet.address);

/** Chỉ hiện form mà ví được dùng. Đây là cho tiện — quyền thật sự do node kiểm tra khi nhận giao dịch */
function showCardsForRole(member, validator) {
  const issuedCurrency = myIssuedCurrency();
  $('#cardTransfer').classList.toggle('hidden', !member);
  $('#cardSwap').classList.toggle('hidden', !member || member.role !== 'bank');
  $('#cardIssuer').classList.toggle('hidden', !issuedCurrency);
  if (issuedCurrency) $('#issuerCcy').textContent = issuedCurrency.code;
  $('#cardGov').classList.toggle('hidden', !validator);
}

function renderMyOffers(offers) {
  const myOffers = offers.filter((offer) => offer.maker === wallet.address || offer.counterparty === wallet.address);
  const rows = myOffers.map(myOfferRow).join('');
  $('#myOffers').innerHTML = rows || emptyRow(4, 'Không có lệnh chào nào liên quan.');
}

function myOfferRow(offer) {
  const iAmMaker = offer.maker === wallet.address;
  const give = moneyHtml(offer.give);
  const receive = moneyHtml(offer.receive);
  const text = iAmMaker
    ? `Tôi trả ${give} (đang khoá), nhận ${receive} từ ${esc(memberLabel(offer.counterparty))}`
    : `${esc(memberLabel(offer.maker))} trả tôi ${give}, đổi lấy ${receive} của tôi`;

  // Chỉ đối tác mới chấp nhận được, và chỉ khi lệnh còn hạn
  const canAccept = !iAmMaker && offer.expiresAt > Date.now();
  const acceptButton = canAccept
    ? `<button class="btn primary small" data-accept="${esc(offer.id)}">Chấp nhận</button>`
    : '';
  const cancelLabel = iAmMaker ? 'Huỷ, lấy lại tiền' : 'Từ chối';
  return `
    <tr>
      <td class="mono">${esc(short(offer.id))}</td>
      <td>${text}</td>
      <td>${dateTime(offer.expiresAt)}</td>
      <td>
        ${acceptButton}
        <button class="btn small" data-cancel="${esc(offer.id)}">${cancelLabel}</button>
      </td>
    </tr>`;
}

/** Các đề xuất mà validator này chưa đồng ý */
function renderPendingProposals(governance, validatorId) {
  const pending = governance.proposals.filter((proposal) => !proposal.approvals.includes(validatorId));
  const cards = pending.map((proposal) => pendingProposalCard(proposal, governance.quorum)).join('');
  $('#govPending').innerHTML = cards || '<span class="muted">Không có đề xuất nào chờ bạn.</span>';
}

function pendingProposalCard(proposal, quorum) {
  return `
    <div class="txcard">
      ${describeAction(proposal.action)}
      <span class="tag warn">${proposal.approvals.length}/${quorum}</span>
      <button class="btn primary small" data-approve="${esc(proposal.id)}">Đồng ý</button>
    </div>`;
}

/* ── 9e. Gắn sự kiện cho màn hình ví ─────────────────────────────────────── */
function bindWallet() {
  $('#unlockForm').onsubmit = onUnlockSubmit;
  $('#lockBtn').onclick = lockWallet;
  bindTxForms();
  // Nút trong bảng bị vẽ lại liên tục, nên nghe sự kiện ở khung cha thay vì gắn vào từng nút
  $('#tab-wallet').addEventListener('click', onWalletButtonClick);
}

async function onUnlockSubmit(event) {
  event.preventDefault(); // chặn trình duyệt tải lại trang khi gửi form
  const message = $('#unlockMsg');
  const button = $('#unlockBtn');
  button.disabled = true;
  message.className = 'msg';
  message.textContent = 'Đang giải mã (PBKDF2 600.000 vòng, mất khoảng 1 giây)…';
  try {
    const file = JSON.parse(await $('#keyFile').files[0].text());
    wallet = await unlock(file, $('#keyPassword').value);
    $('#keyPassword').value = ''; // không để mật khẩu nằm lại trên trang
    message.textContent = '';
    await renderWallet();
  } catch (err) {
    message.className = 'msg error';
    message.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

function lockWallet() {
  wallet = null;
  $('#unlockForm').reset();
  renderWallet();
}

/**
 * Nối một form với hàm gửi giao dịch của nó.
 * fields chứa giá trị các ô nhập, tên lấy theo thuộc tính name trong index.html.
 */
function bindTxForm(selector, send) {
  $(selector).onsubmit = async (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.target));
    try {
      await send(fields, event.target.querySelector('button'));
    } catch (err) {
      toast(err.message, true); // lỗi nhập liệu, vd số tiền sai
    }
  };
}

function bindTxForms() {
  bindTxForm('#fTransfer', sendTransfer);
  bindTxForm('#fSwap', sendSwapOffer);
  bindTxForm('#fMint', sendMint);
  bindTxForm('#fBurn', sendBurn);
  bindTxForm('#fGov', sendFreezeProposal);
}

function sendTransfer(fields, button) {
  const payload = {
    to: fields.to,
    currency: fields.currency,
    amount: parseUnits(fields.amount, ccy(fields.currency).decimals),
    paymentId: fields.paymentId.trim() || `PAY-${Date.now().toString(36).toUpperCase()}`,
    reference: fields.reference,
  };
  return sendTx('transfer', payload, button);
}

function sendSwapOffer(fields, button) {
  const minutes = Math.max(1, Number(fields.minutes) || 10);
  const payload = {
    counterparty: fields.counterparty,
    give: {
      currency: fields.giveCurrency,
      amount: parseUnits(fields.giveAmount, ccy(fields.giveCurrency).decimals),
    },
    receive: {
      currency: fields.receiveCurrency,
      amount: parseUnits(fields.receiveAmount, ccy(fields.receiveCurrency).decimals),
    },
    expiresAt: Date.now() + minutes * 60_000,
  };
  return sendTx('swap_offer', payload, button);
}

function sendMint(fields, button) {
  const currency = myIssuedCurrency();
  const payload = {
    to: fields.to,
    currency: currency.code,
    amount: parseUnits(fields.amount, currency.decimals),
    reference: fields.reference,
  };
  return sendTx('mint', payload, button);
}

function sendBurn(fields, button) {
  const currency = myIssuedCurrency();
  const payload = {
    currency: currency.code,
    amount: parseUnits(fields.amount, currency.decimals),
    reference: '',
  };
  return sendTx('burn', payload, button);
}

function sendFreezeProposal(fields, button) {
  const action = {
    type: 'set_frozen',
    address: fields.member,
    frozen: fields.kind === 'freeze',
    reason: fields.reason,
  };
  return sendTx('gov_propose', { action }, button);
}

/** Thuộc tính data-accept="…" trong HTML đọc được ở đây qua dataset.accept */
function onWalletButtonClick(event) {
  const button = event.target;
  const { accept, cancel, approve } = button.dataset;
  if (accept) sendTx('swap_accept', { offerId: accept }, button);
  if (cancel) sendTx('swap_cancel', { offerId: cancel }, button);
  if (approve) sendTx('gov_approve', { proposalId: approve }, button);
}

/* ═════════════════════════════════════════════════════════════════════════
   10. ĐIỀU HƯỚNG, CẬP NHẬT THỜI GIAN THỰC
   ═════════════════════════════════════════════════════════════════════════ */
// Tên tab (data-tab trong index.html) → hàm vẽ tab đó
const RENDER = {
  overview: renderOverview,
  members: renderMembers,
  currencies: renderCurrencies,
  offers: renderOffers,
  governance: renderGovernance,
  blocks: renderBlocks,
  wallet: renderWallet,
  lookup: loadShared,
  audit: async () => {},
};
let currentTab = 'overview';

/** Vẽ lại tab đang xem */
async function refresh() {
  try {
    await RENDER[currentTab]?.();
  } catch (err) {
    console.error(err);
  }
}

function switchTab(name) {
  currentTab = name;
  $$('#tabs button').forEach((button) => button.classList.toggle('active', button.dataset.tab === name));
  $$('.tab').forEach((section) => section.classList.toggle('active', section.id === `tab-${name}`));
  location.hash = name; // để tải lại trang vẫn ở đúng tab
  refresh();
}

/** Server-Sent Events: node chủ động đẩy tin mỗi khi chốt khối, trang không phải hỏi liên tục */
function connectEvents() {
  // EventSource không cho gửi header nên token phải đi theo địa chỉ
  const tokenQuery = TOKEN ? `?token=${encodeURIComponent(TOKEN)}` : '';
  const events = new EventSource(`/events${tokenQuery}`);
  events.addEventListener('hello', () => {
    $('#liveDot').className = 'dot on';
    $('#liveText').textContent = 'trực tuyến';
  });
  events.addEventListener('block', (event) => {
    const block = JSON.parse(event.data);
    $('#liveText').textContent = `khối #${block.height} lúc ${time(block.timestamp)}`;
    refreshOnNewBlock();
  });
  events.onerror = () => {
    $('#liveDot').className = 'dot off';
    $('#liveText').textContent = 'mất kết nối tới node — đang thử lại…';
  };
}

function refreshOnNewBlock() {
  // Tra cứu và Kiểm toán chỉ chạy khi người dùng bấm nút → có khối mới cũng không tự vẽ lại (muốn mới thì bấm lại)
  if (currentTab === 'lookup' || currentTab === 'audit') return;
  if (currentTab !== 'wallet') refresh();
  else if (wallet) renderWallet().catch(() => {});
}

/* ── Gắn sự kiện cho từng khu vực (riêng ví: bindWallet ở mục 9e) ────────── */
function bindTabs() {
  $$('#tabs button').forEach((button) => {
    button.onclick = () => switchTab(button.dataset.tab);
  });
}

function bindBlocks() {
  $('#blocksBody').onclick = (event) => {
    const row = event.target.closest('tr');
    if (row) showBlock(Number(row.dataset.height));
  };
}

function bindLookup() {
  // Bấm vào hash giao dịch ở BẤT KỲ bảng nào cũng nhảy sang tab Tra cứu
  document.body.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-tx]');
    if (!link) return;
    event.preventDefault();
    switchTab('lookup');
    $('#lookupHash').value = link.dataset.tx;
    lookupTx(link.dataset.tx);
  });
  $('#lookupTx').onsubmit = (event) => {
    event.preventDefault();
    lookupTx($('#lookupHash').value).catch((err) => toast(err.message, true));
  };
  $('#lookupPay').onsubmit = async (event) => {
    event.preventDefault();
    await lookupPayment();
  };
  $('#lookupHist').onsubmit = async (event) => {
    event.preventDefault();
    await lookupHistory();
  };
}

function bindAudit() {
  $('#verifyBtn').onclick = () => verify().catch((err) => toast(err.message, true));
  $('#tamperForm').onsubmit = async (event) => {
    event.preventDefault();
    await tamperBlock();
  };
}

/** Điểm bắt đầu: chạy một lần khi mở trang */
async function init() {
  bindTabs();
  bindBlocks();
  bindLookup();
  bindAudit();
  bindWallet();
  if (!(await cryptoSupported())) {
    $('#cryptoWarn').classList.remove('hidden');
    $('#unlockBtn').disabled = true;
  }

  try {
    await loadShared();
  } catch (err) {
    toast(`Không đọc được dữ liệu từ node: ${err.message}`, true);
  }
  connectEvents();

  const tabInUrl = location.hash.slice(1);
  switchTab(RENDER[tabInUrl] ? tabInUrl : 'overview');

  // Trạng thái đồng thuận thay đổi liên tục giữa các khối → làm mới định kỳ khi đang xem Tổng quan
  setInterval(() => {
    if (currentTab === 'overview' && !document.hidden) refresh();
  }, 1500);
}

init();
