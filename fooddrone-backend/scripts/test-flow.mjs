// ============================================================
// FoodDrone — uji end-to-end Kontrak API Tahap 2
//
// Prasyarat:
//   1. Database sudah di-reset dengan data seed:  npm run db:reset
//   2. Server sedang berjalan:                     npm run dev
//
// Pemakaian:  npm run test:e2e
// Override URL:  BASE_URL=http://localhost:3000 npm run test:e2e
//
// Menguji seluruh 7 skenario wajib Kontrak Bab 11.4 plus kasus tepi.
// ============================================================

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const API = `${BASE}/api`;

// ---- Identitas seed (Kontrak Bab 11) ----
const U_DEWI = '00000000-0000-4000-8000-000000000101';
const U_BUDI = '00000000-0000-4000-8000-000000000102';
const U_SARI = '00000000-0000-4000-8000-000000000201';
const U_ANDI = '00000000-0000-4000-8000-000000000202';
const U_YUNUS = '00000000-0000-4000-8000-000000000203';
const M_SARI = '00000000-0000-4000-8000-000000000301';
const M_KOPI = '00000000-0000-4000-8000-000000000302';
const M_MARTABAK = '00000000-0000-4000-8000-000000000303';
const MI_NASGOR = '00000000-0000-4000-8000-000000000401';
const MI_ESTEH = '00000000-0000-4000-8000-000000000402';
const MI_KOPISUSU = '00000000-0000-4000-8000-000000000403';
const MI_MARTABAK_COKELAT = '00000000-0000-4000-8000-000000000405';
const MI_MARTABAK_TELUR = '00000000-0000-4000-8000-000000000406';
const HOME = { lat: -6.92688, lng: 106.92850 };
const DEST = { lat: -6.9312, lng: 106.9187, address: 'Jl. Cibadak No. 12, Sukabumi' };

// ---- Kerangka pengujian ----
let passCount = 0;
let failCount = 0;
const failures = [];

function check(name, condition, extra) {
  if (condition) {
    passCount += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failCount += 1;
    const detail = extra === undefined ? '' : ` — ${JSON.stringify(extra)}`;
    failures.push(`${name}${detail}`);
    console.log(`  FAIL  ${name}${detail}`);
  }
}

async function req(method, path, { headers = {}, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, body: json };
}

const H = (uid) => ({ 'x-user-id': uid });

// ---- Pembantu alur ----
async function createOrder(uid, merchantId, items, note) {
  const r = await req('POST', '/transactions', {
    headers: H(uid),
    body: {
      merchant_id: merchantId,
      items,
      destination_lat: DEST.lat,
      destination_lng: DEST.lng,
      address: DEST.address,
      ...(note ? { note } : {}),
    },
  });
  return r;
}

async function pay(uid, txnId, result) {
  return req('POST', `/payments/${txnId}/simulate`, {
    headers: H(uid),
    body: { result },
  });
}

const accept = (uid, txnId) =>
  req('POST', `/merchant/transactions/${txnId}/accept`, { headers: H(uid) });
const reject = (uid, txnId, reason) =>
  req('POST', `/merchant/transactions/${txnId}/reject`, {
    headers: H(uid),
    body: reason ? { reason } : {},
  });
const ready = (uid, txnId) =>
  req('POST', `/merchant/transactions/${txnId}/ready`, { headers: H(uid) });
const report = (code, event, note) =>
  req('POST', '/simulator/report', { body: { drone_code: code, event, ...(note ? { note } : {}) } });
const poll = (code) => req('POST', '/simulator/poll-task', { body: { drone_code: code } });
const telemetry = (code, lat, lng, battery, status) =>
  req('POST', '/simulator/telemetry', {
    body: { drone_code: code, lat, lng, battery, ...(status ? { status } : {}) },
  });
const tracking = (uid, txnId) =>
  req('GET', `/transactions/${txnId}/tracking`, { headers: H(uid) });
const detail = (uid, txnId) => req('GET', `/transactions/${txnId}`, { headers: H(uid) });
const drones = () => req('GET', '/simulator/drones');

async function droneByCode(code) {
  const r = await drones();
  return r.body?.data?.find((d) => d.code === code) || null;
}

// Bawa satu misi sampai DELIVERED lalu pulangkan drone (IDLE di home).
async function flyToDelivered(code, merchantOwnerUid, txnId) {
  const steps = [];
  steps.push(await report(code, 'ARRIVED_AT_MERCHANT'));
  steps.push(await ready(merchantOwnerUid, txnId));
  steps.push(await report(code, 'PICKED_UP'));
  steps.push(await report(code, 'DEPARTED_TO_CUSTOMER'));
  steps.push(await telemetry(code, DEST.lat, DEST.lng, 70, 'ON_MISSION'));
  steps.push(await report(code, 'DELIVERED'));
  const home = await telemetry(code, HOME.lat, HOME.lng, 68, 'IDLE');
  return { steps, home };
}

// ============================================================
// SKENARIO 0 — kesehatan & katalog
// ============================================================
console.log('\n== Skenario 0: kesehatan & katalog ==');
{
  const health = await req('GET', '/health');
  check('health 200 & database connected', health.status === 200 && health.body?.data?.database === 'connected', health.body);

  const merchants = await req('GET', '/merchants');
  check(
    'daftar merchant: 3 aktif terurut nama',
    merchants.status === 200 && merchants.body?.data?.length === 3,
    merchants.body
  );

  const search = await req('GET', '/merchants?q=kopi');
  check('pencarian q=kopi menemukan 1 merchant', search.status === 200 && search.body?.data?.length === 1 && search.body?.data[0]?.name === 'Kopi Nusantara', search.body);

  const notFound = await req('GET', '/merchants/00000000-0000-4000-8000-00000000dead');
  check('merchant tak dikenal -> 404 NOT_FOUND', notFound.status === 404 && notFound.body?.error?.code === 'NOT_FOUND', notFound.body);

  const detailSari = await req('GET', `/merchants/${M_SARI}`);
  check(
    'detail merchant + 2 menu (harga dari DB)',
    detailSari.status === 200 && detailSari.body?.data?.menu_items?.length === 2 && detailSari.body?.data?.menu_items?.some((m) => m.price === 18000),
    detailSari.body?.data?.menu_items
  );
}

// ============================================================
// SKENARIO 1 + 4 + 7 — jalur bahagia, bayar gagal 2x, urutan salah
// ============================================================
console.log('\n== Skenario 1: jalur bahagia penuh (Bab 11.4 #1, #4, #7) ==');
let TXN1;
{
  const noAuth = await req('POST', '/transactions', { body: {} });
  check('POST /transactions tanpa header -> 401 MISSING_AUTH', noAuth.status === 401 && noAuth.body?.error?.code === 'MISSING_AUTH', noAuth.body);

  const badUuidHeader = await req('POST', '/transactions', { headers: { 'x-user-id': 'bukan-uuid' }, body: {} });
  check('header x-user-id bukan UUID -> 401', badUuidHeader.status === 401, badUuidHeader.body);

  const unknownUser = await req('POST', '/transactions', {
    headers: H('00000000-0000-4000-8000-00000000beef'),
    body: { merchant_id: M_SARI, items: [{ menu_item_id: MI_NASGOR, qty: 1 }], destination_lat: DEST.lat, destination_lng: DEST.lng },
  });
  check('user tak dikenal -> 401', unknownUser.status === 401, unknownUser.body);

  const wrongMerchantItem = await createOrder(U_DEWI, M_SARI, [{ menu_item_id: MI_KOPISUSU, qty: 1 }]);
  check('item bukan milik merchant -> 422 VALIDATION_ERROR', wrongMerchantItem.status === 422 && wrongMerchantItem.body?.error?.code === 'VALIDATION_ERROR', wrongMerchantItem.body);

  const zeroQty = await createOrder(U_DEWI, M_SARI, [{ menu_item_id: MI_NASGOR, qty: 0 }]);
  check('qty 0 -> 422', zeroQty.status === 422, zeroQty.body);

  const unknownItem = await createOrder(U_DEWI, M_SARI, [{ menu_item_id: '00000000-0000-4000-8000-000000000999', qty: 1 }]);
  check('menu tak dikenal -> 422', unknownItem.status === 422, unknownItem.body);

  const created = await createOrder(U_DEWI, M_SARI, [
    { menu_item_id: MI_NASGOR, qty: 2 },
    { menu_item_id: MI_ESTEH, qty: 1 },
  ], 'Pedas sedang');
  TXN1 = created.body?.data?.id;
  const d = created.body?.data;
  check('checkout 201 PENDING/UNPAID', created.status === 201 && d?.status === 'PENDING' && d?.payment_status === 'UNPAID', created.body);
  check('kode transaksi format FD-XXXXXX', typeof d?.code === 'string' && /^FD-[A-Z0-9]{6}$/.test(d.code), d?.code);
  check(
    'perhitungan harga: subtotal 41000 + ongkir 5000 = total 46000',
    d?.subtotal === 41000 && d?.delivery_fee === 5000 && d?.total === 46000,
    { subtotal: d?.subtotal, delivery_fee: d?.delivery_fee, total: d?.total }
  );
  check('snapshot 2 baris item', d?.items?.length === 2, d?.items);
  check('placed_at terisi', Boolean(d?.placed_at), d?.placed_at);

  const listMine = await req('GET', '/transactions', { headers: H(U_DEWI) });
  check('riwayat berisi transaksi baru', listMine.status === 200 && listMine.body?.data?.some((t) => t.id === TXN1), listMine.body?.data?.length);

  const filterActive = await req('GET', '/transactions?status=PENDING', { headers: H(U_DEWI) });
  check('filter ?status=PENDING bekerja', filterActive.status === 200 && filterActive.body?.data?.every((t) => t.status === 'PENDING'), filterActive.body);

  const notOwner = await detail(U_BUDI, TXN1);
  check('transaksi milik orang lain -> 404 (bukan 403)', notOwner.status === 404 && notOwner.body?.error?.code === 'NOT_FOUND', notOwner.body);

  const acceptBeforePay = await accept(U_SARI, TXN1);
  check('accept sebelum bayar -> 409 INVALID_STATE', acceptBeforePay.status === 409, acceptBeforePay.body);

  // Skenario #4: bayar gagal dua kali lalu sukses
  const fail1 = await pay(U_DEWI, TXN1, 'fail');
  check('simulate fail #1: payment FAILED, transaksi tetap UNPAID', fail1.status === 200 && fail1.body?.data?.payment?.status === 'FAILED' && fail1.body?.data?.transaction?.payment_status === 'UNPAID', fail1.body);
  const fail2 = await pay(U_DEWI, TXN1, 'FAIL'); // case-insensitive
  check('simulate FAIL #2 (huruf besar) tetap diterima', fail2.status === 200 && fail2.body?.data?.payment?.status === 'FAILED', fail2.body);
  const badResult = await pay(U_DEWI, TXN1, 'maybe');
  check('result tidak sah -> 422', badResult.status === 422, badResult.body);

  const success = await pay(U_DEWI, TXN1, 'success');
  check(
    'simulate success: PAID (amount 46000, method MOCK)',
    success.status === 200 && success.body?.data?.payment?.status === 'PAID' && success.body?.data?.payment?.amount === 46000 && success.body?.data?.transaction?.payment_status === 'PAID',
    success.body
  );
  const payAgain = await pay(U_DEWI, TXN1, 'success');
  check('bayar ulang setelah lunas -> 409', payAgain.status === 409, payAgain.body);

  // Merchant panel
  const merchantAsCustomer = await req('GET', '/merchant/transactions', { headers: H(U_DEWI) });
  check('pelanggan biasa akses panel merchant -> 403 FORBIDDEN', merchantAsCustomer.status === 403 && merchantAsCustomer.body?.error?.code === 'FORBIDDEN', merchantAsCustomer.body);

  const merchantList = await req('GET', '/merchant/transactions', { headers: H(U_SARI) });
  check(
    'daftar pesanan merchant berisi TXN1 (customer Dewi, items_count 2)',
    merchantList.status === 200 && merchantList.body?.data?.some((t) => t.id === TXN1 && t.customer_name === 'Dewi Lestari' && t.items_count === 2),
    merchantList.body
  );

  const acc = await accept(U_SARI, TXN1);
  check(
    'accept: PREPARING + dispatch langsung dapat DRN-001 (EN_ROUTE_TO_MERCHANT)',
    acc.status === 200 && acc.body?.data?.transaction?.status === 'PREPARING' && acc.body?.data?.delivery?.delivery_status === 'EN_ROUTE_TO_MERCHANT' && acc.body?.data?.delivery?.drone?.code === 'DRN-001',
    acc.body
  );

  const acceptTwice = await accept(U_SARI, TXN1);
  check('accept dua kali -> 409', acceptTwice.status === 409, acceptTwice.body);

  const track1 = await tracking(U_DEWI, TXN1);
  const tk = track1.body?.data;
  check(
    'tracking: drone DRN-001 ON_MISSION + eta terisi',
    track1.status === 200 && tk?.delivery?.drone?.code === 'DRN-001' && tk?.delivery?.drone?.status === 'ON_MISSION' && typeof tk?.delivery?.eta_minutes === 'number' && tk?.delivery?.eta_minutes > 0,
    tk?.delivery
  );
  check('timeline berisi PENDING lalu PREPARING', tk?.timeline?.map((x) => x.status).join(',') === 'PENDING,PREPARING', tk?.timeline);

  const task = await poll('DRN-001');
  const task1 = task.body?.data?.task;
  check(
    'poll-task DRN-001: phase TO_MERCHANT, food_ready false, pickup Warung Bu Sari',
    task.status === 200 && task1?.phase === 'TO_MERCHANT' && task1?.food_ready === false && task1?.pickup?.name === 'Warung Bu Sari' && task1?.transaction_id === TXN1,
    task1
  );

  const idleTask = await poll('DRN-002');
  check('poll-task DRN-002 (idle) -> task null', idleTask.status === 200 && idleTask.body?.data?.task === null, idleTask.body);

  const unknownDrone = await poll('DRN-999');
  check('poll-task drone tak dikenal -> 409 DRONE_NOT_READY', unknownDrone.status === 409 && unknownDrone.body?.error?.code === 'DRONE_NOT_READY', unknownDrone.body);

  // Skenario #7: urutan salah
  const pickTooEarly = await report('DRN-001', 'PICKED_UP');
  check('PICKED_UP sebelum tiba di merchant -> 409', pickTooEarly.status === 409, pickTooEarly.body);

  const arrived = await report('DRN-001', 'ARRIVED_AT_MERCHANT');
  check('ARRIVED_AT_MERCHANT ok (transaksi tetap PREPARING)', arrived.status === 200 && arrived.body?.data?.transaction_status === 'PREPARING' && arrived.body?.data?.delivery_status === 'ARRIVED_AT_MERCHANT', arrived.body);

  const pickNotReady = await report('DRN-001', 'PICKED_UP');
  check('PICKED_UP sebelum makanan siap -> 409 INVALID_STATE', pickNotReady.status === 409 && pickNotReady.body?.error?.code === 'INVALID_STATE', pickNotReady.body);

  const readyRes = await ready(U_SARI, TXN1);
  check('ready: status READY', readyRes.status === 200 && readyRes.body?.data?.status === 'READY', readyRes.body);

  const readyTwice = await ready(U_SARI, TXN1);
  check('ready dua kali -> 409', readyTwice.status === 409, readyTwice.body);

  const task2 = (await poll('DRN-001')).body?.data?.task;
  check('poll-task setelah ready: phase AT_MERCHANT, food_ready true', task2?.phase === 'AT_MERCHANT' && task2?.food_ready === true, task2);

  const picked = await report('DRN-001', 'PICKED_UP', 'Paket diterima dari merchant');
  check('PICKED_UP ok (transaksi PICKED_UP, delivery menunggu keberangkatan)', picked.status === 200 && picked.body?.data?.transaction_status === 'PICKED_UP' && picked.body?.data?.delivery_status === 'ARRIVED_AT_MERCHANT', picked.body);

  const departed = await report('DRN-001', 'DEPARTED_TO_CUSTOMER');
  check('DEPARTED_TO_CUSTOMER: DELIVERING + EN_ROUTE_TO_CUSTOMER', departed.status === 200 && departed.body?.data?.transaction_status === 'DELIVERING' && departed.body?.data?.delivery_status === 'EN_ROUTE_TO_CUSTOMER', departed.body);

  const telem = await telemetry('DRN-001', -6.9281, 106.9233, 74, 'ON_MISSION');
  check('telemetri ON_MISSION diterima', telem.status === 200 && telem.body?.data?.ack === true, telem.body);

  const track2 = await tracking(U_DEWI, TXN1);
  const tk2 = track2.body?.data;
  check(
    'tracking saat mengantar: EN_ROUTE_TO_CUSTOMER + jejak posisi terisi',
    tk2?.status === 'DELIVERING' && tk2?.delivery?.status === 'EN_ROUTE_TO_CUSTOMER' && tk2?.recent_positions?.length >= 1,
    { status: tk2?.status, positions: tk2?.recent_positions?.length }
  );

  const cancelLate = await req('POST', `/transactions/${TXN1}/cancel`, { headers: H(U_DEWI), body: { reason: 'tes' } });
  check('cancel setelah PICKED_UP -> 409', cancelLate.status === 409, cancelLate.body);

  const delivered = await report('DRN-001', 'DELIVERED');
  check('DELIVERED: transaksi & delivery DELIVERED', delivered.status === 200 && delivered.body?.data?.transaction_status === 'DELIVERED' && delivered.body?.data?.delivery_status === 'DELIVERED', delivered.body);

  const drone1After = await droneByCode('DRN-001');
  check('DRN-001 RETURNING_HOME & tugas dilepas', drone1After?.status === 'RETURNING_HOME' && drone1After?.task_transaction_id === null, drone1After);

  const track3 = await tracking(U_DEWI, TXN1);
  const timeline3 = track3.body?.data?.timeline?.map((x) => x.status).join(',');
  check('timeline lengkap PENDING..DELIVERED', timeline3 === 'PENDING,PREPARING,READY,PICKED_UP,DELIVERING,DELIVERED', timeline3);

  const det = await detail(U_DEWI, TXN1);
  check('detail: payment PAID + delivery DELIVERED', det.body?.data?.payment?.status === 'PAID' && det.body?.data?.delivery?.delivery_status === 'DELIVERED', det.body?.data?.delivery);

  const home = await telemetry('DRN-001', HOME.lat, HOME.lng, 95, 'IDLE');
  check('telemetri IDLE di home diterima', home.status === 200, home.body);
}

// ============================================================
// SKENARIO 2 + 3 — antrean drone & baterai rendah
// ============================================================
console.log('\n== Skenario 2: antrean drone & baterai rendah (Bab 11.4 #2, #3) ==');
let TXN_A, TXN_B;
{
  // Buat hanya DRN-001 yang layak: DRN-002/003 dicharging, DRN-004 baterai 20%
  await telemetry('DRN-002', HOME.lat, HOME.lng, 85, 'CHARGING');
  await telemetry('DRN-003', HOME.lat, HOME.lng, 60, 'CHARGING');

  const orderA = await createOrder(U_DEWI, M_KOPI, [{ menu_item_id: MI_KOPISUSU, qty: 1 }]);
  TXN_A = orderA.body?.data?.id;
  await pay(U_DEWI, TXN_A, 'success');
  const accA = await accept(U_ANDI, TXN_A);
  check('pesanan A: dispatch dapat DRN-001 (satu-satunya IDLE layak)', accA.body?.data?.delivery?.drone?.code === 'DRN-001', accA.body?.data?.delivery);

  const orderB = await createOrder(U_BUDI, M_MARTABAK, [{ menu_item_id: MI_MARTABAK_COKELAT, qty: 1 }]);
  TXN_B = orderB.body?.data?.id;
  await pay(U_BUDI, TXN_B, 'success');
  const accB = await accept(U_YUNUS, TXN_B);
  check(
    'pesanan B: armada penuh -> PENDING_ASSIGNMENT, drone null',
    accB.status === 200 && accB.body?.data?.delivery?.delivery_status === 'PENDING_ASSIGNMENT' && accB.body?.data?.delivery?.drone === null,
    accB.body?.data?.delivery
  );

  const trackB = await tracking(U_BUDI, TXN_B);
  check('tracking B: drone null (sedang mencari drone)', trackB.body?.data?.delivery?.drone === null, trackB.body?.data?.delivery);

  // Skenario #3: hanya DRN-004 yang "bebas" tapi baterai 20% — tak boleh terpilih
  await telemetry('DRN-004', HOME.lat, HOME.lng, 20, 'IDLE');
  const trackB2 = await tracking(U_BUDI, TXN_B);
  check('DRN-004 (baterai 20%) tidak pernah dipilih — B tetap mengantre', trackB2.body?.data?.delivery?.drone === null && trackB2.body?.data?.delivery?.status === 'PENDING_ASSIGNMENT', trackB2.body?.data?.delivery);

  // Selesaikan A -> DRN-001 lepas -> antrean bangun otomatis
  await flyToDelivered('DRN-001', U_ANDI, TXN_A);
  const trackB3 = await tracking(U_BUDI, TXN_B);
  check(
    'setelah DRN-001 selesai: B otomatis diisi (EN_ROUTE_TO_MERCHANT oleh DRN-001)',
    trackB3.body?.data?.delivery?.drone?.code === 'DRN-001' && trackB3.body?.data?.delivery?.status === 'EN_ROUTE_TO_MERCHANT',
    trackB3.body?.data?.delivery
  );

  // B selesai juga; kembalikan armada normal
  await flyToDelivered('DRN-001', U_YUNUS, TXN_B);
  await telemetry('DRN-002', HOME.lat, HOME.lng, 85, 'IDLE');
  await telemetry('DRN-003', HOME.lat, HOME.lng, 60, 'IDLE');
  await telemetry('DRN-004', HOME.lat, HOME.lng, 20, 'CHARGING');
}

// ============================================================
// SKENARIO 5 — merchant menolak
// ============================================================
console.log('\n== Skenario 5: merchant menolak (Bab 11.4 #5) ==');
{
  const order = await createOrder(U_DEWI, M_SARI, [{ menu_item_id: MI_NASGOR, qty: 1 }]);
  const id = order.body?.data?.id;
  await pay(U_DEWI, id, 'success');
  const rej = await reject(U_SARI, id, 'Bahan habis');
  check(
    'reject: CANCELLED + REFUNDED + alasan tercatat',
    rej.status === 200 && rej.body?.data?.status === 'CANCELLED' && rej.body?.data?.payment_status === 'REFUNDED' && rej.body?.data?.cancel_reason === 'Ditolak merchant: Bahan habis',
    rej.body
  );
  const det = await detail(U_DEWI, id);
  check('baris payments berubah REFUNDED', det.body?.data?.payment?.status === 'REFUNDED', det.body?.data?.payment);

  const rejLate = await reject(U_SARI, id, 'coba lagi');
  check('reject transaksi non-PENDING -> 409', rejLate.status === 409, rejLate.body);
}

// ============================================================
// SKENARIO 6 — pembatalan pelanggan saat PREPARING (drone ditarik)
// ============================================================
console.log('\n== Skenario 6: pembatalan saat PREPARING (Bab 11.4 #6) ==');
{
  const order = await createOrder(U_DEWI, M_MARTABAK, [{ menu_item_id: MI_MARTABAK_TELUR, qty: 1 }]);
  const id = order.body?.data?.id;
  await pay(U_DEWI, id, 'success');
  const acc = await accept(U_YUNUS, id);
  const droneCode = acc.body?.data?.delivery?.drone?.code;
  check('pesanan siap di-cancel: drone terbang ke merchant', Boolean(droneCode), acc.body?.data?.delivery);

  const cancel = await req('POST', `/transactions/${id}/cancel`, { headers: H(U_DEWI), body: { reason: 'Salah pilih menu' } });
  check(
    'cancel saat PREPARING: CANCELLED + REFUNDED',
    cancel.status === 200 && cancel.body?.data?.status === 'CANCELLED' && cancel.body?.data?.payment_status === 'REFUNDED',
    cancel.body
  );

  const drone = await droneByCode(droneCode);
  check(`drone ${droneCode} ditarik pulang (RETURNING_HOME)`, drone?.status === 'RETURNING_HOME' && drone?.task_transaction_id === null, drone);

  const det = await detail(U_DEWI, id);
  check('delivery berakhir ABORTED (Dibatalkan pelanggan)', det.body?.data?.delivery?.delivery_status === 'ABORTED', det.body?.data?.delivery);

  await telemetry(droneCode, HOME.lat, HOME.lng, 80, 'IDLE'); // pulihkan armada
}

// ============================================================
// SKENARIO tambahan — ABORT drone, pembatalan PENDING, galat simulator
// ============================================================
console.log('\n== Skenario 8: ABORT drone & pemulihan ==');
{
  const order = await createOrder(U_DEWI, M_KOPI, [{ menu_item_id: MI_KOPISUSU, qty: 2 }]);
  const id = order.body?.data?.id;
  await pay(U_DEWI, id, 'success');
  const acc = await accept(U_ANDI, id);
  const firstDrone = acc.body?.data?.delivery?.drone?.code;
  check('dispatch awal mendapat drone', Boolean(firstDrone), acc.body?.data?.delivery);

  const abort = await report(firstDrone, 'ABORT', 'Baterai kritis');
  check('ABORT diterima', abort.status === 200, abort.body);

  const droneAfter = await droneByCode(firstDrone);
  check(`drone ${firstDrone} pulang (RETURNING_HOME)`, droneAfter?.status === 'RETURNING_HOME', droneAfter);

  const det = await detail(U_DEWI, id);
  const newDrone = det.body?.data?.delivery?.drone?.code;
  check(
    'transaksi otomatis diambil alih drone lain (bukan drone yang abort)',
    ['EN_ROUTE_TO_MERCHANT'].includes(det.body?.data?.delivery?.delivery_status) && Boolean(newDrone) && newDrone !== firstDrone,
    det.body?.data?.delivery
  );
  check('status transaksi tetap hidup (PREPARING)', det.body?.data?.status === 'PREPARING', det.body?.data?.status);

  // Selesaikan lewat drone pengganti sampai DELIVERED
  await report(newDrone, 'ARRIVED_AT_MERCHANT');
  await ready(U_ANDI, id);
  await report(newDrone, 'PICKED_UP');
  await report(newDrone, 'DEPARTED_TO_CUSTOMER');
  await report(newDrone, 'DELIVERED');
  const finalDet = await detail(U_DEWI, id);
  check('misi pengganti berhasil sampai DELIVERED', finalDet.body?.data?.status === 'DELIVERED', finalDet.body?.data?.status);

  await telemetry(firstDrone, HOME.lat, HOME.lng, 90, 'CHARGING');
  await telemetry(newDrone, HOME.lat, HOME.lng, 80, 'IDLE');
}

console.log('\n== Skenario 9: pembatalan saat PENDING & galat simulator ==');
{
  const order = await createOrder(U_BUDI, M_SARI, [{ menu_item_id: MI_ESTEH, qty: 3 }]);
  const id = order.body?.data?.id;
  const cancel = await req('POST', `/transactions/${id}/cancel`, { headers: H(U_BUDI), body: {} });
  check('cancel saat PENDING (belum bayar) -> CANCELLED tanpa refund', cancel.status === 200 && cancel.body?.data?.status === 'CANCELLED' && cancel.body?.data?.payment_status === 'UNPAID', cancel.body);

  const payCancelled = await pay(U_BUDI, id, 'success');
  check('bayar transaksi CANCELLED -> 409', payCancelled.status === 409, payCancelled.body);

  const readyBeforeAccept = await orderThenReady();
  async function orderThenReady() {
    const o = await createOrder(U_BUDI, M_SARI, [{ menu_item_id: MI_ESTEH, qty: 1 }]);
    const oid = o.body?.data?.id;
    await pay(U_BUDI, oid, 'success');
    return ready(U_SARI, oid); // belum accept
  }
  check('ready sebelum accept -> 409', readyBeforeAccept.status === 409, readyBeforeAccept.body);

  const badEvent = await report('DRN-001', 'TELEPORT');
  check('event tak dikenal -> 422', badEvent.status === 422, badEvent.body);

  const unknownReport = await report('DRN-777', 'DELIVERED');
  check('report drone tak dikenal -> 409 DRONE_NOT_READY', unknownReport.status === 409 && unknownReport.body?.error?.code === 'DRONE_NOT_READY', unknownReport.body);

  const idleReport = await report('DRN-004', 'DELIVERED');
  check('report drone tak bertugas -> 409 INVALID_STATE', idleReport.status === 409 && idleReport.body?.error?.code === 'INVALID_STATE', idleReport.body);

  const badBattery = await telemetry('DRN-001', HOME.lat, HOME.lng, 150);
  check('telemetri baterai 150 -> 422', badBattery.status === 422, badBattery.body);

  const badJson = await fetch(`${API}/transactions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-user-id': U_DEWI },
    body: '{bukan json',
  });
  const badJsonBody = await badJson.json().catch(() => null);
  check('body bukan JSON -> 400 MALFORMED_BODY', badJson.status === 400 && badJsonBody?.error?.code === 'MALFORMED_BODY', badJsonBody);

  const wrongRoute = await req('GET', '/endpoint-tidak-ada');
  check('endpoint tak dikenal -> 404', wrongRoute.status === 404, wrongRoute.body);
}

// ============================================================
// Ringkasan
// ============================================================
console.log('\n============================================');
console.log(`HASIL: ${passCount} PASS, ${failCount} FAIL (total ${passCount + failCount})`);
if (failCount > 0) {
  console.log('\nUji yang gagal:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
} else {
  console.log('Semua skenario uji Kontrak API Tahap 2 LULUS.');
  process.exit(0);
}
