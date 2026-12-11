export function parseMemberBatch(text) {
    const rows = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (rows.length < 1 || rows.length > 50) throw new Error('Enter between 1 and 50 members.');
    const fields = { count: String(rows.length) };
    const ids = new Set();
    rows.forEach((row, index) => {
        const parts = row.split('|').map(value => value.trim());
        if (parts.length !== 3) throw new Error(`Row ${index + 1}: use ID | Full name | student or staff.`);
        const [id, name, rawType] = parts;
        const type = rawType.toLowerCase();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !name || name.length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(name) || !['student', 'staff'].includes(type)) {
            throw new Error(`Row ${index + 1}: enter a valid ID, name and member type.`);
        }
        if (ids.has(id)) throw new Error(`Row ${index + 1}: duplicate member ID ${id}.`);
        ids.add(id);
        fields[`${index}.memberId`] = id;
        fields[`${index}.name`] = name;
        fields[`${index}.type`] = type;
    });
    return fields;
}
