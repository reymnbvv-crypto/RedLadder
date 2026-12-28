import raw from '../../data/scenarios/transfer.json' with { type: 'json' }
import { validateOffices, type OfficeBook } from '../domain/offices.ts'

// 公開驗收的虛構劇本。與史料、候選及存檔隔離，情境間不共用可變物件。
export function initialBook():OfficeBook {
  const book=structuredClone(raw) as OfficeBook
  validateOffices(book)
  return book
}
