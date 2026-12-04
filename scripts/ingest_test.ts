import { deepStrictEqual as assertEquals } from "node:assert";
import { splitSections } from "./ingest.ts";

Deno.test("découpe un fichier par section ##, sans le titre #", () => {
  const md = "# Projets\n\n## Autelixo\nUn SaaS.\n\n## Lead Router\nUn back-office.\nAvec IA.\n";
  assertEquals(splitSections("projets.md", md), [
    { source: "projets.md", title: "Autelixo", content: "Autelixo\nUn SaaS." },
    { source: "projets.md", title: "Lead Router", content: "Lead Router\nUn back-office.\nAvec IA." },
  ]);
});

Deno.test("ignore les sections vides et le texte avant la première section", () => {
  const md = "# Titre\nIntro sans section.\n\n## Vide\n\n## Pleine\nContenu\n";
  assertEquals(splitSections("a.md", md), [
    { source: "a.md", title: "Pleine", content: "Pleine\nContenu" },
  ]);
});
