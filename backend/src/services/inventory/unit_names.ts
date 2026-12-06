// Only unambiguous aliases; never convert quantities or conflate different units.
export function inventoryUnitKey(value: string): string {
    const key = value.trim().replace(/\s+/g, " ").toLowerCase();
    switch (key) {
        case "pc":
        case "pcs":
        case "piece":
        case "pieces":
            return "pcs";
        case "l":
        case "liter":
        case "liters":
        case "litre":
        case "litres":
            return "liter";
        case "box":
        case "boxes":
            return "box";
        case "set":
        case "sets":
            return "set";
        case "kit":
        case "kits":
            return "kit";
        case "roll":
        case "rolls":
            return "roll";
        case "kg":
        case "kilogram":
        case "kilograms":
            return "kg";
        case "g":
        case "gram":
        case "grams":
            return "g";
        case "ml":
        case "milliliter":
        case "milliliters":
        case "millilitre":
        case "millilitres":
            return "ml";
        default:
            return key;
    }
}
