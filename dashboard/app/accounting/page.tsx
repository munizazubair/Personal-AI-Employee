"use client"

import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Calculator, Receipt, Wallet, AlertCircle } from "lucide-react"

const fetcher = (url: string) => fetch(url).then(res => res.json())

interface Invoice {
  id: number
  name: string
  partner_name: string
  invoice_date: string | null
  amount_total: number
  amount_residual: number
  state: string
  move_type: string
}

interface Expense {
  id: number
  name: string
  date: string | null
  total_amount: number
  state: string
  employee: string
}

interface BalanceEntry {
  account: string
  debit: number
  credit: number
  balance: number
  count: number
}

export default function AccountingPage() {
  const { data: invoiceData } = useSWR<{ invoices: Invoice[]; total: number; error?: string }>(
    "/api/accounting/invoices", fetcher, { refreshInterval: 30000 }
  )
  const { data: expenseData } = useSWR<{ expenses: Expense[]; total: number; error?: string }>(
    "/api/accounting/expenses", fetcher, { refreshInterval: 30000 }
  )
  const { data: balanceData } = useSWR<{ balance: BalanceEntry[]; total: number; error?: string }>(
    "/api/accounting/balance", fetcher, { refreshInterval: 30000 }
  )

  const hasError = invoiceData?.error || expenseData?.error || balanceData?.error
  const totalOutstanding = invoiceData?.invoices?.reduce((sum, inv) => sum + (inv.amount_residual || 0), 0) ?? 0
  const totalExpenses = expenseData?.expenses?.reduce((sum, exp) => sum + (exp.total_amount || 0), 0) ?? 0

  return (
    <div className="space-y-6">
      {hasError && (
        <Card className="border-yellow-500/50 bg-yellow-500/5">
          <CardContent className="flex items-center gap-2 pt-4">
            <AlertCircle className="h-4 w-4 text-yellow-500" />
            <p className="text-sm text-yellow-600">
              {invoiceData?.error || expenseData?.error || balanceData?.error}
              {" "}— Make sure Odoo is running at localhost:8069
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Invoices</CardTitle>
            <Receipt className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{invoiceData?.total ?? "..."}</div>
            <p className="text-xs text-muted-foreground">
              Outstanding: ${totalOutstanding.toFixed(2)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Expenses</CardTitle>
            <Calculator className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{expenseData?.total ?? "..."}</div>
            <p className="text-xs text-muted-foreground">
              Total: ${totalExpenses.toFixed(2)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accounts</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{balanceData?.total ?? "..."}</div>
            <p className="text-xs text-muted-foreground">Account groups</p>
          </CardContent>
        </Card>
      </div>

      {/* Invoices Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          {invoiceData?.invoices && invoiceData.invoices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">Invoice</th>
                    <th className="pb-2 font-medium">Partner</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 font-medium text-right">Amount</th>
                    <th className="pb-2 font-medium text-right">Due</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceData.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{inv.name}</td>
                      <td className="py-2">{inv.partner_name}</td>
                      <td className="py-2">{inv.invoice_date || "—"}</td>
                      <td className="py-2 text-right">${inv.amount_total.toFixed(2)}</td>
                      <td className="py-2 text-right">${inv.amount_residual.toFixed(2)}</td>
                      <td className="py-2">
                        <Badge variant={inv.state === "posted" ? "default" : "secondary"}>
                          {inv.state}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {invoiceData?.error ? "Unable to load invoices" : "No invoices found"}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Expenses Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Expenses</CardTitle>
        </CardHeader>
        <CardContent>
          {expenseData?.expenses && expenseData.expenses.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">Description</th>
                    <th className="pb-2 font-medium">Employee</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 font-medium text-right">Amount</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {expenseData.expenses.map((exp) => (
                    <tr key={exp.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{exp.name}</td>
                      <td className="py-2">{exp.employee}</td>
                      <td className="py-2">{exp.date || "—"}</td>
                      <td className="py-2 text-right">${exp.total_amount.toFixed(2)}</td>
                      <td className="py-2">
                        <Badge variant={exp.state === "approved" ? "default" : "secondary"}>
                          {exp.state}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {expenseData?.error ? "Unable to load expenses" : "No expenses found"}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Balance Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Account Balance Summary</CardTitle>
        </CardHeader>
        <CardContent>
          {balanceData?.balance && balanceData.balance.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">Account</th>
                    <th className="pb-2 font-medium text-right">Debit</th>
                    <th className="pb-2 font-medium text-right">Credit</th>
                    <th className="pb-2 font-medium text-right">Balance</th>
                    <th className="pb-2 font-medium text-right">Entries</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceData.balance.map((entry, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2 font-medium">{entry.account}</td>
                      <td className="py-2 text-right">${entry.debit.toFixed(2)}</td>
                      <td className="py-2 text-right">${entry.credit.toFixed(2)}</td>
                      <td className="py-2 text-right font-medium">
                        <span className={entry.balance >= 0 ? "text-green-600" : "text-red-600"}>
                          ${entry.balance.toFixed(2)}
                        </span>
                      </td>
                      <td className="py-2 text-right">{entry.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {balanceData?.error ? "Unable to load balance data" : "No account data found"}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
