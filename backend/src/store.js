// All database access. `query(sql, params)` resolves to { rows }.
// Rows of kind 'cv' (from the removed CV builder) are kept, but never listed, opened or counted.
const LIST = `d.id, d.name, d.kind, d.template, d.file_size as "size", d.pages,
  d.created_at as "createdAt", d.updated_at as "updatedAt", d.free_exported_at as "freeExportedAt",
  exists(select 1 from payments p where p.user_id = d.user_id and p.file_hash = d.file_hash and p.status = 'success') as paid`;

export function createStore(query) {
  const one = async (sql, params) => (await query(sql, params)).rows[0] ?? null;
  return {
    list: async (user) => (await query(`select ${LIST} from documents d where d.user_id = $1 and d.kind = 'pdf' order by d.updated_at desc`, [user])).rows,
    get: (user, id) => one(`select ${LIST}, d.data, d.file, d.file_hash as "fileHash" from documents d where d.user_id = $1 and d.id = $2 and d.kind = 'pdf'`, [user, id]),
    usage: (user) => one(`select count(*)::int as count, coalesce(sum(file_size), 0)::int as bytes from documents where user_id = $1 and kind = 'pdf'`, [user]),
    create: (user, d) => one(`insert into documents (user_id, name, kind, template, data, file, file_size, file_hash, pages)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [user, d.name, d.kind, d.template ?? null, d.data ?? null, d.file ?? null, d.file?.length ?? 0, d.fileHash ?? null, d.pages ?? null]),
    update: (user, id, d) => one(`update documents set name = $3, template = $4, data = $5, file = $6, file_size = $7, file_hash = $8, pages = $9, updated_at = now()
      where user_id = $1 and id = $2 and kind = $10 returning id`,
      [user, id, d.name, d.template ?? null, d.data ?? null, d.file ?? null, d.file?.length ?? 0, d.fileHash ?? null, d.pages ?? null, d.kind]),
    rename: (user, id, name) => one(`update documents set name = $3, updated_at = now() where user_id = $1 and id = $2 returning id`, [user, id, name]),
    remove: (user, id) => one(`delete from documents where user_id = $1 and id = $2 returning id`, [user, id]),
    markFree: (user, id) => query(`update documents set free_exported_at = now() where user_id = $1 and id = $2`, [user, id]),

    paidFor: (user, hash) => one(`select * from payments where user_id = $1 and file_hash = $2 and status = 'success' limit 1`, [user, hash]),
    pendingFor: (documentId, hash) => one(`select *, extract(epoch from now() - created_at)::int as age from payments where document_id = $1 and file_hash = $2 and status = 'pending'`, [documentId, hash]),
    createPayment: (p) => one(`insert into payments (user_id, document_id, file_hash, amount, phone, reference)
      values ($1,$2,$3,$4,$5,$6) on conflict do nothing returning *`, [p.userId, p.documentId, p.fileHash, p.amount, p.phone, p.reference]),
    payment: (user, id) => one(`select * from payments where user_id = $1 and id = $2`, [user, id]),
    paymentByReference: (reference) => one(`select * from payments where reference = $1`, [reference]),
    setProviderId: (id, providerId) => query(`update payments set provider_id = $2, updated_at = now() where id = $1`, [id, providerId]),
    // A confirmed success is final. A late success may still replace 'failed' or 'expired'.
    setStatus: (id, status, receipt) => query(`update payments set status = $2, receipt = coalesce($3, receipt), updated_at = now()
      where id = $1 and status <> 'success' and status <> $2`, [id, status, receipt ?? null]),
  };
}
