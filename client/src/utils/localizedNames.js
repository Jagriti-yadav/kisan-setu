export function localizedField(englishValue, hindiValue, language) {
  if (language === 'hi' && hindiValue) return hindiValue;
  return englishValue || hindiValue || '';
}

export function localizedName(entity, language) {
  if (!entity || typeof entity !== 'object') return '';
  return localizedField(
    entity.name ?? entity.cropName ?? entity.centreName,
    entity.nameHi ?? entity.cropNameHi ?? entity.centreNameHi,
    language,
  );
}

export function searchableNameText(...values) {
  return values
    .flatMap((value) => {
      if (!value) return [];
      if (typeof value === 'string') return [value];
      return [
        value.name,
        value.nameHi,
        value.cropName,
        value.cropNameHi,
        value.centreName,
        value.centreNameHi,
      ];
    })
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
