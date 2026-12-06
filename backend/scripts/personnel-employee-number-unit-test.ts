import assert from "node:assert/strict";
import { nextEmployeeNumber } from "../src/services/personnel/employee_number.js";

assert.equal(nextEmployeeNumber([]), "SA-0001");
assert.equal(nextEmployeeNumber(["SA-0001", "SA-0009", "SA-0003"]), "SA-0010");
assert.equal(
    nextEmployeeNumber(["SA-9999", "SA-10000", "SA-0020"]),
    "SA-10001",
);
assert.equal(nextEmployeeNumber(["legacy-1", "sa-0007"]), "SA-0008");
assert.equal(
    nextEmployeeNumber(["SA-9007199254740992"]),
    "SA-9007199254740993",
);
assert.throws(() => nextEmployeeNumber(["SA-99999999999999999"]), /exhausted/);
console.log("Employee number allocation: 6 assertions passed.");
