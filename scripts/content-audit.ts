// Prints the editorial candidate report: npm run audit:content
// Report-only by design — see scripts/content-audit-lib.ts.
import { CONCEPTS, TRACKS } from "../src/content/concepts";
import { audit, renderReport } from "./content-audit-lib";

process.stdout.write(renderReport(audit(CONCEPTS, TRACKS)));
