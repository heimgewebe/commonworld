import copy
import json
import unittest
from pathlib import Path

from scripts.locale_registry import match_registry_locale
from scripts.validate_locale_release import load_contract, validate_contract

ROOT = Path(__file__).resolve().parents[1]


class LocaleReleaseContractTests(unittest.TestCase):
    def setUp(self) -> None:
        self.contract = load_contract(ROOT / "docs/architecture/locale-release.contract.json")

    def test_current_runtime_and_released_surfaces_match_contract(self) -> None:
        self.assertEqual(validate_contract(self.contract, ROOT), [])


    def test_catalog_growth_does_not_invalidate_ui_release_evidence(self) -> None:
        from unittest.mock import patch
        import scripts.validate_locale_release as validator
        from scripts.locale_review_evidence import reviewed_source_pack_sha256

        entry = self.contract["locale_registry"]["es"]
        original = validator._sha256
        surfaces = {ROOT / path for path in entry["surface_files"].values()}
        # Simulate regenerated pages and a changed overlay with the historical
        # evidence and UI pack intact; catalog validation runs independently.
        def digest(path):
            if path in surfaces or path == ROOT / "catalog/locales/es.json":
                return "0" * 64
            return original(path)
        with patch.object(validator, "_sha256", side_effect=digest):
            errors = validator._release_evidence_errors(
                "es", entry, self.contract, ROOT,
                set(self.contract["release_gate"]["required_surfaces"]),
                original(ROOT / "assets/locales/wave1-locales.json"),
                reviewed_source_pack_sha256(ROOT / "assets/locales/wave1-locales.json"),
            )
        self.assertEqual(errors, [])

    def test_changed_ui_pack_and_review_receipt_are_rejected(self) -> None:
        from unittest.mock import patch
        import scripts.validate_locale_release as validator
        from scripts.locale_review_evidence import reviewed_source_pack_sha256

        entry = self.contract["locale_registry"]["es"]
        original = validator._sha256
        evidence = json.loads((ROOT / entry["release_evidence"]["path"]).read_text())
        receipt = ROOT / evidence["evidence_receipts"]["independent_language_review"]["source"]
        with patch.object(validator, "_sha256", side_effect=lambda path: "0" * 64 if path == receipt else original(path)):
            errors = validator._release_evidence_errors(
                "es", entry, self.contract, ROOT,
                set(self.contract["release_gate"]["required_surfaces"]),
                "0" * 64, reviewed_source_pack_sha256(ROOT / "assets/locales/wave1-locales.json"),
            )
        self.assertIn("release evidence pack digest is stale for es", errors)
        self.assertIn("release evidence receipt source is stale for es/independent_language_review: sha256 mismatch", errors)

    def test_changed_ui_template_is_rejected(self) -> None:
        from unittest.mock import patch
        import scripts.validate_locale_release as validator

        original = validator._sha256
        template = ROOT / "scripts/render_public_shell.py"
        with patch.object(validator, "_sha256", side_effect=lambda path: "0" * 64 if path == template else original(path)):
            errors = validator.validate_contract(self.contract, ROOT)
        self.assertIn("release evidence UI source digest is stale: scripts/render_public_shell.py", errors)

    def test_independent_review_inputs_match_the_exact_wave1_pack(self) -> None:
        """Historical reviews remain immutable; only independently reviewed deltas may differ."""
        import hashlib

        from scripts.locale_review_evidence import (
            normalized_review_source_bytes,
            reviewed_source_pack_sha256,
        )

        pack_path = ROOT / "assets/locales/wave1-locales.json"
        pack = json.loads(pack_path.read_text(encoding="utf-8"))
        reviewed_digest = reviewed_source_pack_sha256(pack_path)
        incremental_path = ROOT / "docs/evidence/locale-releases/stale-ui-2026-10-27-model-assisted-review.json"
        incremental = json.loads(incremental_path.read_text(encoding="utf-8"))
        review = incremental["review"]
        current_digest = hashlib.sha256(pack_path.read_bytes()).hexdigest()
        entry = self.contract["locale_registry"]["es"]
        evidence = json.loads((ROOT / entry["release_evidence"]["path"]).read_text())
        receipt = json.loads((ROOT / evidence["evidence_receipts"]["independent_language_review"]["source"]).read_text())
        # Verify the latest reviewed map-choice delta before reconstructing
        # the previous spatial review. No historical receipt is relabelled.
        map_binding = receipt["map_choice_delta_review"]
        map_source = ROOT / map_binding["source"]
        self.assertEqual(hashlib.sha256(map_source.read_bytes()).hexdigest(), map_binding["sha256"])
        map_delta = json.loads(map_source.read_text(encoding="utf-8"))
        self.assertEqual(map_delta["source_pack_sha256"], current_digest)
        self.assertEqual(map_delta["reviewed_source_pack_sha256"], reviewed_digest)
        self.assertEqual(map_binding["source_pack_sha256"], current_digest)
        self.assertEqual(map_binding["reviewed_source_pack_sha256"], reviewed_digest)
        self.assertEqual(map_delta["added_keys"], ["map_project_choices_title", "map_project_choices_close"])
        expected_verdicts = {locale: "PASS" for locale in ("en", "de", *pack["locales"])}
        self.assertEqual(map_delta["review"]["locale_verdicts"], expected_verdicts)
        self.assertEqual(map_binding["verdicts"], expected_verdicts)
        self.assertEqual(map_delta["review"]["blocking_findings"], [])
        self.assertTrue(map_delta["controller_recomputed_pack_digests"])
        for payload in pack["locales"].values():
            for key in map_delta["added_keys"]:
                self.assertTrue(payload["ui"][key].strip())
                self.assertNotIn(key, payload["static"])
                del payload["ui"][key]
        current_digest = hashlib.sha256(
            (json.dumps(pack, ensure_ascii=False, indent=2) + "\n").encode()
        ).hexdigest()
        reviewed_digest = hashlib.sha256(normalized_review_source_bytes(pack)).hexdigest()
        self.assertEqual(current_digest, map_delta["baseline_source_pack_sha256"])
        self.assertEqual(current_digest, map_binding["baseline_source_pack_sha256"])
        self.assertEqual(reviewed_digest, map_delta["baseline_reviewed_source_pack_sha256"])

        binding = receipt["spatial_delta_review"]
        source = ROOT / binding["source"]
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), binding["sha256"])
        delta = json.loads(source.read_text())
        self.assertEqual(delta["source_pack_sha256"], current_digest)
        self.assertEqual(delta["reviewed_source_pack_sha256"], reviewed_digest)
        self.assertEqual(binding["source_pack_sha256"], current_digest)
        self.assertEqual(binding["reviewed_source_pack_sha256"], reviewed_digest)
        self.assertEqual(delta["verdicts"], {locale: "PASS" for locale in pack["locales"]})
        self.assertEqual(binding["verdicts"], delta["verdicts"])

        # Reconstruct the prior reviewed pack using only the reviewed delta.
        # The exact prior byte digest rejects any other change, including
        # changes to pre-existing spatial fields.
        for locale, payload in pack["locales"].items():
            old = json.loads((ROOT / f"docs/evidence/locale-review-inputs/{locale}.json").read_text())["payload"]
            for key in delta["initial_review"]["reviewed_keys_by_locale"][locale]:
                if key.startswith("spatial_"):
                    self.assertEqual(payload["ui"][key], payload["static"][key])
                    self.assertNotIn(key, old["ui"])
                    self.assertNotIn(key, old["static"])
                    del payload["ui"][key]
                    del payload["static"][key]
                else:
                    self.assertIn(key, ("shell_046", "shell_058", "shell_102"))
                    payload["shell"][key] = old["shell"][key]
        prior_digest = hashlib.sha256((json.dumps(pack, ensure_ascii=False, indent=2) + "\n").encode()).hexdigest()
        self.assertEqual(incremental["source_pack_sha256"], prior_digest)
        self.assertEqual(incremental["source_pack_path"], "assets/locales/wave1-locales.json")
        self.assertEqual(incremental["reviewed_key"], "ui.curation_stale")
        self.assertEqual(review["reviewed_source_sha256"], prior_digest)
        self.assertEqual(review["verdict"], "PASS")
        self.assertEqual(review["blocking_findings"], [])
        self.assertTrue(review["model_assisted"])
        self.assertFalse(review["native_or_human_review_claimed"])
        self.assertTrue(incremental["controller_recomputed_exact_source_sha256"])
        self.assertIn("whole_locale_release_approval", incremental["does_not_establish"])
        self.assertEqual(set(review["reviewed_locales"]), set(pack["locales"]))

        # Remove only the additional, independently reviewed field. Everything
        # else must exactly reconstruct the *historical* source pack and its
        # immutable independent-review inputs. This must not relabel the old
        # review as if it had reviewed the new warning as well.
        historical_pack = copy.deepcopy(pack)
        for payload in historical_pack["locales"].values():
            self.assertIn("curation_stale", payload["ui"])
            self.assertEqual(payload["ui"]["curation_stale"].count("{next}"), 1)
            del payload["ui"]["curation_stale"]
        historical_digest = hashlib.sha256(
            normalized_review_source_bytes(historical_pack)
        ).hexdigest()

        for locale, payload in historical_pack["locales"].items():
            review_input = json.loads(
                (ROOT / f"docs/evidence/locale-review-inputs/{locale}.json").read_text(
                    encoding="utf-8"
                )
            )
            reviewed_payload = copy.deepcopy(payload)
            reviewed_payload["meta"]["independent_language_review"] = "pending"
            self.assertEqual(review_input["locale"], locale)
            self.assertEqual(review_input["source_pack_sha256"], historical_digest)
            self.assertEqual(review_input["reviewed_source_pack_sha256"], historical_digest)
            self.assertEqual(review_input["payload"], reviewed_payload)
            self.assertTrue(review_input["claims"]["derived_without_translation_changes"])
            self.assertFalse(review_input["claims"]["release_evidence"])
            self.assertFalse(review_input["claims"]["native_or_human_review"])
        self.assertNotEqual(reviewed_digest, historical_digest)

    def test_independent_language_review_receipt_preserves_raw_evidence(self) -> None:
        import hashlib

        receipt = json.loads(
            (ROOT / "docs/evidence/locale-releases/receipts/shared/independent-language-review.json").read_text(
                encoding="utf-8"
            )
        )
        self.assertEqual(receipt["status"], "passed")
        self.assertRegex(receipt["reviewed_source_pack_sha256"], r"^[0-9a-f]{64}$")
        self.assertEqual(set(receipt["locale_verdicts"]), set(self.contract["rollout"]["wave_1"]))
        self.assertTrue(all(item["status"] == "passed" for item in receipt["locale_verdicts"].values()))
        for source in receipt["raw_sources"]:
            path = ROOT / source["path"]
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), source["sha256"])
            self.assertRegex(source["label"], r"^(?:(?:initial|final)-(?:es-fr|pt-ar)-(?:findings|pass)|final-hi-pass)$")
        self.assertEqual(receipt["finding_history"]["final_findings"], [])
        for source in receipt["catalog_review"]["source_receipts"]:
            path = ROOT / source["path"]
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), source["sha256"])
        self.assertEqual(set(receipt["catalog_review"]["coverage"]["locales"]), set(self.contract["rollout"]["wave_1"]))
        self.assertTrue(receipt["catalog_review"]["coverage"]["all_entries_reviewed"])
        self.assertFalse(receipt["review_class"]["claims_native_or_human_review"])

    def test_browser_registry_excludes_governance_evidence_pointers(self) -> None:
        from scripts.build_locale_runtime import runtime_locale_registry

        contract = copy.deepcopy(self.contract)
        contract["locale_registry"]["es"]["release_evidence"] = {
            "path": "docs/evidence/locale-releases/es.json",
            "sha256": "a" * 64,
        }
        projected = runtime_locale_registry(contract)
        self.assertEqual(projected["es"]["status"], "released")
        self.assertNotIn("candidate_evidence_path", projected["es"])
        self.assertNotIn("release_evidence", projected["es"])
        self.assertIn("surface_files", projected["es"])

    def test_candidate_locale_cannot_be_published_without_release_evidence(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["locale_registry"]["es"]["status"] = "candidate"
        contract["locale_registry"]["es"].pop("release_evidence")
        errors = validate_contract(contract, ROOT)
        self.assertTrue(
            any("candidate locale es must not be released" == error for error in errors)
        )
        # UI release of es must not require a Spanish catalogue-content policy copy.
        self.assertNotIn(
            "summary specificity policy missing for released locale es",
            errors,
        )
        self.assertNotIn(
            "summary specificity policy missing for published content language es",
            errors,
        )

    def test_release_gate_requires_locale_specific_summary_policy(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["release_gate"][
            "catalog_summary_specificity_policy_required"
        ] = False
        errors = validate_contract(contract, ROOT)
        self.assertIn(
            "release gate must require a locale-aware catalog summary specificity policy",
            errors,
        )

    def test_primary_subtag_matches_region_specific_released_locale(self) -> None:
        self.assertEqual(
            match_registry_locale(["pt-PT"], statuses=("released",), root=ROOT),
            "pt-BR",
        )
        self.assertEqual(
            match_registry_locale(["pt"], statuses=("released",), root=ROOT),
            "pt-BR",
        )

    def test_hindi_primary_and_region_tags_match_released_locale(self) -> None:
        self.assertEqual(
            match_registry_locale(["hi-IN", "de-DE"], statuses=("released",), root=ROOT),
            "hi",
        )
        self.assertEqual(
            match_registry_locale(["hi"], statuses=("released",), root=ROOT),
            "hi",
        )

    def test_requested_chinese_script_mismatch_advances_to_next_preference(self) -> None:
        self.assertEqual(
            match_registry_locale(["zh-Hant", "fr-CA"], statuses=("released",), root=ROOT),
            "fr",
        )
        self.assertEqual(
            match_registry_locale(["zh-TW", "fr-CA"], statuses=("released",), root=ROOT),
            "fr",
        )
        self.assertEqual(
            match_registry_locale(["zh-CN", "fr-CA"], statuses=("released",), root=ROOT),
            "zh-Hans",
        )
        self.assertEqual(
            match_registry_locale(["zh-SG", "fr-CA"], statuses=("released",), root=ROOT),
            "zh-Hans",
        )
        for preference in ("zh-HK", "zh-MO"):
            self.assertEqual(
                match_registry_locale([preference, "fr-CA"], statuses=("released",), root=ROOT),
                "fr",
            )

    def test_script_mismatch_policy_is_contractually_fail_closed(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["tag_policy"]["matching_order"] = [
            "exact",
            "language_script",
            "primary_language",
            "default_locale",
        ]
        contract["tag_policy"]["requested_script_mismatch_must_not_cross_scripts"] = False
        contract["tag_policy"]["region_inferred_script_counts_as_script_for_matching"] = False
        contract["tag_policy"]["region_script_inference"]["zh"]["Hant"] = ["TW"]
        errors = validate_contract(contract, ROOT)
        self.assertTrue(any("script mismatch" in error for error in errors))
        self.assertTrue(any("region-inferred scripts" in error for error in errors))
        self.assertTrue(any("matching order" in error for error in errors))
        self.assertTrue(any("region script inference" in error for error in errors))

    def test_region_specific_candidates_respect_inferred_chinese_scripts(self) -> None:
        import tempfile

        contract = {
            "decision": {"default_locale": "en"},
            "locale_registry": {
                "en": {"status": "released"},
                "zh-CN": {"status": "released"},
                "zh-TW": {"status": "candidate"},
            },
        }
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            contract_path = root / "docs/architecture/locale-release.contract.json"
            contract_path.parent.mkdir(parents=True)
            contract_path.write_text(json.dumps(contract), encoding="utf-8")
            self.assertEqual(
                match_registry_locale(["zh-Hans"], statuses=("released",), root=root),
                "zh-CN",
            )
            self.assertEqual(
                match_registry_locale(["zh-Hant"], statuses=("candidate",), root=root),
                "zh-TW",
            )
            self.assertEqual(
                match_registry_locale(["zh-HK"], statuses=("candidate",), root=root),
                "zh-TW",
            )
            self.assertEqual(
                match_registry_locale(["zh-Hant", "en"], statuses=("released",), root=root),
                "en",
            )

    def test_location_based_language_inference_is_rejected(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["decision"]["automatic_selection"]["geolocation_must_not_influence_locale"] = False
        self.assertTrue(any("geolocation" in error for error in validate_contract(contract, ROOT)))

    def test_partial_translation_cannot_pass_the_release_gate(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["release_gate"]["translation_coverage_ratio"] = 0.99
        contract["release_gate"]["untranslated_ui_markers_max"] = 1
        errors = validate_contract(contract, ROOT)
        self.assertTrue(any("100%" in error for error in errors))
        self.assertTrue(any("markers" in error for error in errors))

    def test_rollout_waves_are_disjoint_and_not_yet_selectable(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["rollout"]["wave_2"].append("es")
        self.assertTrue(any("duplicate" in error for error in validate_contract(contract, ROOT)))

    def test_arabic_keeps_rtl_as_an_early_architecture_gate(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["locale_registry"]["ar"]["direction"] = "ltr"
        self.assertTrue(any("Arabic" in error for error in validate_contract(contract, ROOT)))

    def test_content_languages_remain_independent_from_interface_languages(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["content_language_policy"]["independent_from_interface_locales"] = False
        self.assertTrue(any("independent_from_interface_locales" in error for error in validate_contract(contract, ROOT)))

    def test_malformed_locale_lists_fail_closed_without_exception(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["decision"]["released_locales"] = ["en", {}]
        contract["rollout"]["wave_1"] = ["es", {}]
        errors = validate_contract(contract, ROOT)
        self.assertTrue(any("released_locales" in error for error in errors))
        self.assertTrue(any("Wave 1" in error or "rollout waves" in error for error in errors))

    def test_registry_requires_stable_native_and_english_names(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["locale_registry"]["pt-BR"]["native_name"] = " "
        contract["locale_registry"]["ar"]["english_name"] = ""
        errors = validate_contract(contract, ROOT)
        self.assertTrue(any("pt-BR" in error and "native_name" in error for error in errors))
        self.assertTrue(any("ar" in error and "english_name" in error for error in errors))

    def test_default_and_fallback_locales_must_be_released(self) -> None:
        contract = copy.deepcopy(self.contract)
        contract["decision"]["default_locale"] = "id"
        contract["decision"]["fallback_locale"] = "ja"
        errors = validate_contract(contract, ROOT)
        self.assertTrue(any("default_locale must be released" == error for error in errors))
        self.assertTrue(any("fallback_locale must be released" == error for error in errors))



    def test_catalog_review_writer_independence_is_identity_agnostic_and_fail_closed(self) -> None:
        from scripts.validate_locale_release import _catalog_review_is_independent

        self.assertTrue(
            _catalog_review_is_independent(
                {"writer_independence": "independent_from_grok_4_5_writer"}
            )
        )
        self.assertTrue(
            _catalog_review_is_independent(
                {
                    "writer_independence": "independent_from_catalog_translation_writer",
                    "writer": "GPT-5.6 Sol via ChatGPT",
                    "reviewer": "Claude Opus 5 via Claude Pro",
                }
            )
        )
        self.assertFalse(
            _catalog_review_is_independent(
                {
                    "writer_independence": "independent_from_catalog_translation_writer",
                    "writer": "same-agent",
                    "reviewer": "same-agent",
                }
            )
        )
        self.assertFalse(
            _catalog_review_is_independent(
                {"writer_independence": "independent_from_catalog_translation_writer"}
            )
        )

    def test_release_evidence_scaffold_stays_pending_without_passed_receipts(self) -> None:
        from scripts.generate_locale_release_evidence import build_scaffold

        scaffold = build_scaffold("es")
        self.assertEqual(scaffold["schema_version"], 2)
        self.assertEqual(scaffold["status"], "pending")
        self.assertRegex(scaffold["catalog_overlay_sha256"], r"^[0-9a-f]{64}$")
        self.assertFalse(scaffold["gate_results"]["independent_language_review_passed"])
        self.assertNotEqual(scaffold["source_pack_sha256"], scaffold["reviewed_source_pack_sha256"])
        self.assertRegex(scaffold["reviewed_source_pack_sha256"], r"^[0-9a-f]{64}$")
        self.assertFalse(scaffold["review_class"]["claims_native_or_human_review"])
        self.assertTrue(scaffold["review_class"]["model_assisted_editorial_review"])
        self.assertTrue(scaffold["review_class"]["post_fix_review_required"])

    def test_release_evidence_schema_rejects_unknown_root_field(self) -> None:
        from scripts.validate_locale_release import _release_evidence_schema_errors

        schema = json.loads(
            (ROOT / "docs/architecture/locale-release-evidence.schema.json").read_text(
                encoding="utf-8"
            )
        )
        evidence = json.loads(
            (ROOT / "docs/evidence/locale-releases/es.json").read_text(encoding="utf-8")
        )
        evidence["note"] = "schema typo must fail closed"

        errors = _release_evidence_schema_errors("es", evidence, schema)
        self.assertTrue(
            any(
                "Additional properties are not allowed" in error and "'note'" in error
                for error in errors
            ),
            errors,
        )


    def test_release_evidence_requires_current_pack_and_honest_review_class(self) -> None:
        import hashlib
        import tempfile
        from scripts.validate_locale_release import _release_evidence_errors

        contract = copy.deepcopy(self.contract)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            surfaces = {"index": "es.html", "method": "method.es.html", "proposal": "propose.es.html"}
            for relative in surfaces.values():
                (root / relative).write_text('<html lang="es" dir="ltr"></html>\n', encoding="utf-8")
            evidence = {
                "schema_version": 2,
                "kind": "commonworld.ui_locale_release_evidence",
                "locale": "es",
                "status": "released",
                "source_revision": "a" * 40,
                "source_pack_sha256": "b" * 64,
                "reviewed_source_pack_sha256": "d" * 64,
                "catalog_overlay_sha256": "f" * 64,
                "surface_sha256": {name: hashlib.sha256((root / relative).read_bytes()).hexdigest() for name, relative in surfaces.items()},
                "gate_results": {
                    "required_surfaces_passed": sorted(contract["release_gate"]["required_surfaces"]),
                    "translation_coverage_ratio": 1.0,
                    "untranslated_ui_markers": 0,
                    "missing_runtime_keys": 0,
                    "machine_translation_only": False,
                    "independent_language_review_passed": True,
                    "keyboard_and_screen_reader_review_passed": True,
                    "browser_smoke_passed": True,
                    "state_preservation_smoke_passed": True,
                    "directional_layout_review": "not_required",
                    "mixed_script_review": "not_required",
                },
                "evidence_receipts": {},
                "review_class": {
                    "machine_translation_only": False,
                    "independent_of_writer": True,
                    "model_assisted_editorial_review": True,
                    "claims_native_or_human_review": True,
                    "digest_bound": True,
                    "findings_based": True,
                    "post_fix_review_required": True,
                },
            }
            evidence_path = root / "docs/evidence/locale-releases/es.json"
            evidence_path.parent.mkdir(parents=True)
            evidence_path.write_text(json.dumps(evidence), encoding="utf-8")
            entry = {
                "status": "released",
                "direction": "ltr",
                "surface_files": surfaces,
                "release_evidence": {
                    "path": "docs/evidence/locale-releases/es.json",
                    "sha256": hashlib.sha256(evidence_path.read_bytes()).hexdigest(),
                },
            }
            errors = _release_evidence_errors(
                "es", entry, contract, root,
                set(contract["release_gate"]["required_surfaces"]),
                "c" * 64,
                "e" * 64,
            )
            self.assertIn("release evidence pack digest is stale for es", errors)
            self.assertIn("release evidence reviewed source pack digest is stale for es", errors)
            self.assertIn("release evidence must not overclaim native or human review for es", errors)


    def test_release_evidence_receipt_source_must_match_sha256(self) -> None:
        import hashlib
        import tempfile
        from scripts.validate_locale_release import _release_evidence_errors

        contract = copy.deepcopy(self.contract)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            receipt_dir = root / "docs/evidence/locale-releases/receipts/es"
            receipt_dir.mkdir(parents=True)
            receipt_path = receipt_dir / "independent_language_review.json"
            receipt_path.write_text('{"status":"pending"}\n', encoding="utf-8")
            digest = hashlib.sha256(receipt_path.read_bytes()).hexdigest()
            surfaces = {
                "index": "es.html",
                "method": "method.es.html",
                "proposal": "propose.es.html",
            }
            for relative in surfaces.values():
                target = root / relative
                target.write_text(f"<html lang=\"es\" dir=\"ltr\"><body>{relative}</body></html>\n", encoding="utf-8")
            evidence = {
                "schema_version": 2,
                "kind": "commonworld.ui_locale_release_evidence",
                "locale": "es",
                "status": "released",
                "source_revision": "a" * 40,
                "source_pack_sha256": "c" * 64,
                "reviewed_source_pack_sha256": "d" * 64,
                "catalog_overlay_sha256": "e" * 64,
                "surface_sha256": {
                    name: hashlib.sha256((root / relative).read_bytes()).hexdigest()
                    for name, relative in surfaces.items()
                },
                "gate_results": {
                    "required_surfaces_passed": sorted(contract["release_gate"]["required_surfaces"]),
                    "translation_coverage_ratio": 1.0,
                    "untranslated_ui_markers": 0,
                    "missing_runtime_keys": 0,
                    "machine_translation_only": False,
                    "independent_language_review_passed": True,
                    "keyboard_and_screen_reader_review_passed": True,
                    "browser_smoke_passed": True,
                    "state_preservation_smoke_passed": True,
                    "directional_layout_review": "not_required",
                    "mixed_script_review": "not_required",
                },
                "review_class": {
                    "machine_translation_only": False,
                    "independent_of_writer": True,
                    "model_assisted_editorial_review": True,
                    "claims_native_or_human_review": False,
                    "digest_bound": True,
                    "findings_based": True,
                    "post_fix_review_required": True,
                },
                "evidence_receipts": {
                    name: {
                        "source": f"docs/evidence/locale-releases/receipts/es/{name}.json",
                        "sha256": digest if name == "independent_language_review" else ("b" * 64),
                    }
                    for name in contract["release_evidence"]["required_receipts"]
                },
            }
            evidence_path = root / "docs/evidence/locale-releases/es.json"
            evidence_path.parent.mkdir(parents=True, exist_ok=True)
            evidence_path.write_text(json.dumps(evidence), encoding="utf-8")
            entry = {
                "status": "released",
                "direction": "ltr",
                "surface_files": surfaces,
                "release_evidence": {
                    "path": "docs/evidence/locale-releases/es.json",
                    "sha256": hashlib.sha256(evidence_path.read_bytes()).hexdigest(),
                },
            }
            errors = _release_evidence_errors(
                "es",
                entry,
                contract,
                root,
                set(contract["release_gate"]["required_surfaces"]),
                "c" * 64,
                "d" * 64,
            )
            self.assertTrue(any("receipt source is missing" in error or "stale" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
