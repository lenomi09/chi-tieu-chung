/** Tên gọi = từ cuối của họ tên đầy đủ ("Nguyễn Văn An" -> "An"). */
export function givenName(name: string) {
  const parts = name.trim().split(/\s+/)
  return parts[parts.length - 1] ?? ''
}

/** Chữ cái đầu của TÊN GỌI (từ cuối: "Nguyễn Văn An" -> "A") làm avatar tròn. */
export function nameInitial(name: string) {
  return givenName(name).charAt(0).toUpperCase() || '?'
}

/**
 * Nhãn avatar NGẮN NHẤT mà vẫn phân biệt được các thành viên.
 *
 * Chỉ lấy 1 chữ cái đầu của tên gọi thì "Hiển" và "Hoàng" đều ra "H" — hai
 * avatar giống hệt nhau, nhìn không biết ai là ai. Hàm này nhóm theo chữ cái
 * đầu rồi KÉO DÀI dần cho tới khi khác nhau: "H" -> "HI"/"HO" -> "HIE"/"HOA".
 * Nhóm chỉ có 1 người thì vẫn giữ 1 chữ cái cho gọn.
 *
 * Trả về Map khoá theo TÊN ĐẦY ĐỦ (tên thành viên trong nhóm là duy nhất).
 */
export function avatarLabels(names: string[]): Map<string, string> {
  const labels = new Map<string, string>()
  const givens = new Map<string, string>()
  for (const name of names) givens.set(name, givenName(name).toUpperCase())

  const byFirstLetter = new Map<string, string[]>()
  for (const [name, given] of givens) {
    const key = given.charAt(0) || '?'
    byFirstLetter.set(key, [...(byFirstLetter.get(key) ?? []), name])
  }

  for (const [firstLetter, group] of byFirstLetter) {
    if (group.length === 1) {
      labels.set(group[0], firstLetter)
      continue
    }
    // Kéo dài dần độ dài tiền tố trong nhóm cho tới khi mỗi người một nhãn.
    const maxLength = Math.max(...group.map((name) => givens.get(name)!.length))
    for (let length = 2; length <= maxLength; length++) {
      const buckets = new Map<string, string[]>()
      for (const name of group) {
        const key = givens.get(name)!.slice(0, length)
        buckets.set(key, [...(buckets.get(key) ?? []), name])
      }
      for (const [key, bucket] of buckets) {
        if (bucket.length === 1) labels.set(bucket[0], key)
      }
      if (buckets.size === group.length) break
    }
    // Tên gọi giống hệt nhau (không thể phân biệt bằng tiền tố) -> dùng cả tên gọi.
    for (const name of group) if (!labels.has(name)) labels.set(name, givens.get(name)!)
  }

  return labels
}
