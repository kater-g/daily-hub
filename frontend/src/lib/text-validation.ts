// ZWJ и variation selectors нужны эмодзи; combining marks нужны диакритике.
// Убираем их только из проверки наличия видимого содержимого, не из результата.
export function hasVisibleText(value: string): boolean {
  return value.replace(/[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Mark}\u2800\u3164\uffa0]/gu, "").length > 0;
}

export function hasControlCharacters(value: string): boolean {
  return /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value);
}
