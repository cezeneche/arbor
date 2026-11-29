// Layer 1. Which language a text is in, from its commonest words. Pure. It only
// decides how carefully numbers are read, so when it is not clear it says so.

const COMMON: Record<string, string> = {
  en: 'the of and to in for from this your with on by at is are date invoice total number delivery supply',
  de: 'der die das und von für mit den dem ist nicht rechnung datum menge lieferung gesamt nummer zur bei',
  fr: 'le la les des du et pour dans avec est une sur facture date quantité livraison numéro par aux',
  es: 'el la los las del y para con una por que factura fecha cantidad entrega número en es',
  it: 'il lo gli della del e per con una che fattura data quantità consegna numero di da',
  nl: 'de het een van en voor met op is niet factuur datum hoeveelheid levering totaal nummer bij',
  pl: 'i w na do z dla nie jest oraz faktura data ilość dostawa razem numer od przez',
  tr: 've ile bir için bu olarak fatura tarih miktar teslim toplam numarası no birim ihracatçı',
}
const WORDS = Object.entries(COMMON).map(([code, words]) => [code, new Set(words.split(' '))] as const)

export function detectTextLanguage(text: string): string {
  const tokens = text.toLowerCase().match(/\p{L}+/gu) ?? []
  const scores = WORDS.map(([code, set]) => ({ code, n: tokens.filter(t => set.has(t)).length })).sort(
    (a, b) => b.n - a.n,
  )
  const [best, next] = scores
  return best.n >= 3 && best.n > next.n * 1.3 ? best.code : 'unknown'
}
