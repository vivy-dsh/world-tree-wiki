import { DatabaseSync } from 'node:sqlite'

// Preserve the vault lease and synchronous, all-or-nothing index updates.
export default class VaultDatabase extends DatabaseSync {
  close() { if (this.isOpen) super.close() }
  get open() { return this.isOpen }
  pragma(sql) { this.exec('PRAGMA ' + sql) }
  transaction(work) {
    return (...args) => {
      this.exec('BEGIN IMMEDIATE')
      try {
        const result = work(...args)
        this.exec('COMMIT')
        return result
      } catch (error) {
        if (this.isTransaction) this.exec('ROLLBACK')
        throw error
      }
    }
  }
}
