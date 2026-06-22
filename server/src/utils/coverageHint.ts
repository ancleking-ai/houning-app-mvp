export interface CoverageHintInput {
  coverage_ratio?: number | null;
  main_match_count?: number | null;
  main_total?: number | null;
  missing_count?: number | null;
  missing_on_sale?: number | null;
  match_count?: number | null;
}

/** 购后/小宁话术：覆盖率说明（无句末标点） */
export function buildCoverageHintClause(input: CoverageHintInput): string {
  const ratio = input.coverage_ratio;
  const mainMatch = input.main_match_count;
  const mainTotal = input.main_total;

  if (mainTotal != null && mainTotal > 0 && mainMatch != null) {
    if (ratio != null && ratio >= 75) {
      return `主材 ${mainMatch}/${mainTotal} 已备齐（备料 ${ratio}%），今晚就能做`;
    }
    if (ratio != null && ratio >= 60) {
      return `主材 ${mainMatch}/${mainTotal} · 备料 ${ratio}%，再补少量辅料即可`;
    }
    if (ratio != null) {
      return `主材 ${mainMatch}/${mainTotal} · 备料 ${ratio}%`;
    }
    return `主材 ${mainMatch}/${mainTotal}`;
  }

  if (ratio != null && ratio >= 60) {
    return `备料 ${ratio}%，今晚就能开做`;
  }

  if (input.missing_on_sale != null && input.missing_on_sale > 0) {
    const missing = input.missing_count ?? input.missing_on_sale;
    return `还差 ${missing} 样，其中 ${input.missing_on_sale} 样正在特价`;
  }

  if (input.match_count != null && input.match_count > 0) {
    return `${input.match_count} 样刚买食材能用上`;
  }

  return "";
}
