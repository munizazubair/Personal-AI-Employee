/**
 * Odoo JSON-RPC client for the dashboard.
 * Reads credentials from environment or falls back to .mcp.json config.
 */

import fs from "fs"
import path from "path"
import http from "http"

function getOdooConfig() {
  // Try environment variables first
  if (process.env.ODOO_URL) {
    return {
      url: process.env.ODOO_URL,
      db: process.env.ODOO_DB || "odoo",
      user: process.env.ODOO_USER || "admin",
      password: process.env.ODOO_PASSWORD || "admin",
    }
  }

  // Fall back to .mcp.json
  try {
    const mcpPath = path.resolve(process.cwd(), "..", ".mcp.json")
    const mcp = JSON.parse(fs.readFileSync(mcpPath, "utf-8"))
    const odooEnv = mcp.mcpServers?.odoo?.env || {}
    return {
      url: odooEnv.ODOO_URL || "http://localhost:8069",
      db: odooEnv.ODOO_DB || "odoo",
      user: odooEnv.ODOO_USER || "admin",
      password: odooEnv.ODOO_PASSWORD || "admin",
    }
  } catch {
    return {
      url: "http://localhost:8069",
      db: "odoo",
      user: "admin",
      password: "admin",
    }
  }
}

let cachedUid: number | null = null

function jsonRpc(baseUrl: string, endpoint: string, params: Record<string, unknown>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl)
    const payload = JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "call",
      params,
    })

    const options = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
      },
    }

    const req = http.request(options, (res) => {
      let data = ""
      res.on("data", (chunk: Buffer) => { data += chunk })
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data)
          if (parsed.error) {
            reject(new Error(parsed.error.data?.message || parsed.error.message || JSON.stringify(parsed.error)))
          } else {
            resolve(parsed.result)
          }
        } catch {
          reject(new Error(`Invalid JSON from Odoo: ${data.substring(0, 200)}`))
        }
      })
    })

    req.on("error", reject)
    req.setTimeout(10000, () => {
      req.destroy()
      reject(new Error("Odoo connection timeout (10s)"))
    })
    req.write(payload)
    req.end()
  })
}

async function authenticate(): Promise<number> {
  if (cachedUid) return cachedUid

  const config = getOdooConfig()
  const result = await jsonRpc(config.url, "/jsonrpc", {
    service: "common",
    method: "authenticate",
    args: [config.db, config.user, config.password, {}],
  })

  if (!result) throw new Error("Odoo authentication failed")
  cachedUid = result as number
  return cachedUid
}

async function executeKw(model: string, method: string, args: unknown[], kwargs: Record<string, unknown> = {}): Promise<unknown> {
  const config = getOdooConfig()
  const uid = await authenticate()

  return jsonRpc(config.url, "/jsonrpc", {
    service: "object",
    method: "execute_kw",
    args: [config.db, uid, config.password, model, method, args, kwargs],
  })
}

export async function listInvoices(limit = 20, state?: string, moveType?: string) {
  const domain: unknown[][] = []
  if (state) domain.push(["state", "=", state])
  if (moveType) domain.push(["move_type", "=", moveType])

  const invoices = await executeKw("account.move", "search_read", [domain], {
    fields: ["id", "name", "partner_id", "invoice_date", "amount_total", "amount_residual", "state", "move_type"],
    limit,
    order: "create_date desc",
  }) as Record<string, unknown>[]

  return invoices.map((inv) => ({
    id: inv.id,
    name: inv.name || "Draft",
    partner_name: Array.isArray(inv.partner_id) ? inv.partner_id[1] : String(inv.partner_id || ""),
    invoice_date: inv.invoice_date || null,
    amount_total: inv.amount_total || 0,
    amount_residual: inv.amount_residual || 0,
    state: inv.state || "draft",
    move_type: inv.move_type || "out_invoice",
  }))
}

export async function listExpenses(limit = 20, state?: string) {
  const domain: unknown[][] = []
  if (state) domain.push(["state", "=", state])

  const expenses = await executeKw("hr.expense", "search_read", [domain], {
    fields: ["id", "name", "date", "total_amount", "state", "employee_id"],
    limit,
    order: "create_date desc",
  }) as Record<string, unknown>[]

  return expenses.map((exp) => ({
    id: exp.id,
    name: exp.name || "",
    date: exp.date || null,
    total_amount: exp.total_amount || 0,
    state: exp.state || "draft",
    employee: Array.isArray(exp.employee_id) ? exp.employee_id[1] : String(exp.employee_id || ""),
  }))
}

export async function getBalance(accountType?: string) {
  const domain: unknown[][] = []
  if (accountType) domain.push(["account_id.account_type", "=", accountType])

  const lines = await executeKw("account.move.line", "read_group", [domain], {
    fields: ["account_id", "debit", "credit"],
    groupby: ["account_id"],
    lazy: false,
  }) as Record<string, unknown>[]

  return lines.map((line) => ({
    account: Array.isArray(line.account_id) ? line.account_id[1] : String(line.account_id || ""),
    debit: (line.debit as number) || 0,
    credit: (line.credit as number) || 0,
    balance: ((line.debit as number) || 0) - ((line.credit as number) || 0),
    count: (line.__count as number) || 0,
  }))
}
