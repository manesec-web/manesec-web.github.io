function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeAssetUrl(value: string): boolean {
  if (value.startsWith("//")) return false;
  if (
    value.startsWith("./") ||
    value.startsWith("../") ||
    value.startsWith("/")
  ) {
    return true;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    return isHttpUrl(value);
  }
  return true;
}

export function validateSetting(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return ["setting 必须是对象"];
  }
  if (!nonEmptyString(value.title)) {
    errors.push("setting.title 必须是非空字符串");
  }
  if (value.logo !== undefined) {
    if (typeof value.logo !== "string") {
      errors.push("setting.logo 必须是字符串");
    } else if (
      value.logo.trim() !== "" &&
      !isSafeAssetUrl(value.logo.trim())
    ) {
      errors.push(
        `setting.logo 必须是合法的相对路径或 http/https 地址: ${value.logo}`,
      );
    }
  }
  if (typeof value.description !== "string") {
    errors.push("setting.description 必须是字符串");
  }
  if (!nonEmptyString(value.lang)) {
    errors.push("setting.lang 必须是非空字符串");
  }
  if (
    value.defaultTheme !== "light" &&
    value.defaultTheme !== "dark" &&
    value.defaultTheme !== "system"
  ) {
    errors.push("setting.defaultTheme 必须是 light、dark 或 system");
  }
  if (value.defaultView !== "icon" && value.defaultView !== "list") {
    errors.push("setting.defaultView 必须是 icon 或 list");
  }
  if (!nonEmptyString(value.searchPlaceholder)) {
    errors.push("setting.searchPlaceholder 必须是非空字符串");
  }
  if (value.gtmId !== undefined) {
    if (typeof value.gtmId !== "string") {
      errors.push("setting.gtmId 必须是字符串");
    } else if (
      value.gtmId.trim() !== "" &&
      !/^GTM-[A-Z0-9]+$/i.test(value.gtmId.trim())
    ) {
      errors.push(
        `setting.gtmId 格式无效，应为 GTM-XXXX: ${value.gtmId}`,
      );
    }
  }
  if (value.gaMeasurementId !== undefined) {
    if (typeof value.gaMeasurementId !== "string") {
      errors.push("setting.gaMeasurementId 必须是字符串");
    } else if (
      value.gaMeasurementId.trim() !== "" &&
      !/^G-[A-Z0-9]+$/i.test(value.gaMeasurementId.trim())
    ) {
      errors.push(
        `setting.gaMeasurementId 格式无效，应为 G-XXXX: ${value.gaMeasurementId}`,
      );
    }
  }
  return errors;
}

export function validateCatalog(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return ["catalog 必须是对象"];
  }
  const categories = value.categories;
  if (!Array.isArray(categories)) {
    return ["catalog.categories 必须是数组"];
  }
  if (categories.length === 0) {
    errors.push("catalog.categories 不能为空");
  }

  const categoryIds = new Set<string>();
  const itemIds = new Set<string>();

  categories.forEach((cat, ci) => {
    const path = `categories[${ci}]`;
    if (!isRecord(cat)) {
      errors.push(`${path} 必须是对象`);
      return;
    }

    if (!nonEmptyString(cat.id)) {
      errors.push(`${path}.id 必须是非空字符串`);
    } else if (categoryIds.has(cat.id)) {
      errors.push(`${path}.id 重复: ${cat.id}`);
    } else {
      categoryIds.add(cat.id);
    }

    if (!nonEmptyString(cat.title)) {
      errors.push(`${path}.title 必须是非空字符串`);
    }

    if (!Array.isArray(cat.items)) {
      errors.push(`${path}.items 必须是数组`);
      return;
    }

    cat.items.forEach((item, ii) => {
      const ipath = `${path}.items[${ii}]`;
      if (!isRecord(item)) {
        errors.push(`${ipath} 必须是对象`);
        return;
      }

      if (!nonEmptyString(item.id)) {
        errors.push(`${ipath}.id 必须是非空字符串`);
      } else if (itemIds.has(item.id)) {
        errors.push(`${ipath}.id 重复: ${item.id}`);
      } else {
        itemIds.add(item.id);
      }

      if (!nonEmptyString(item.title)) {
        errors.push(`${ipath}.title 必须是非空字符串`);
      }

      if (typeof item.url !== "string") {
        errors.push(`${ipath}.url 必须是字符串`);
      } else if (!isHttpUrl(item.url)) {
        errors.push(`${ipath}.url 必须是 http/https 地址: ${item.url}`);
      }

      for (const field of ["commitLog", "github"] as const) {
        const val = item[field];
        if (val === undefined) continue;
        if (typeof val !== "string") {
          errors.push(`${ipath}.${field} 必须是字符串`);
        } else if (val.trim() !== "" && !isHttpUrl(val.trim())) {
          errors.push(`${ipath}.${field} 必须是 http/https 地址: ${val}`);
        }
      }

      if (item.badge !== undefined && typeof item.badge !== "string") {
        errors.push(`${ipath}.badge 必须是字符串`);
      }

      if (typeof item.description !== "string") {
        errors.push(`${ipath}.description 必须是字符串`);
      }

      if (typeof item.icon !== "string") {
        errors.push(`${ipath}.icon 必须是字符串`);
      }

      if (!Array.isArray(item.tags)) {
        errors.push(`${ipath}.tags 必须是字符串数组`);
      } else if (!item.tags.every((tag) => typeof tag === "string")) {
        errors.push(`${ipath}.tags 必须是字符串数组`);
      }
    });
  });

  return errors;
}
