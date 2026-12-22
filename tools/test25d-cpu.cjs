'use strict';
// CPU and synthetic DOM verification only; this does not launch a browser.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
for(const dir of ['commands-20261024','input-controls-20261024','phase-events-20261024','coop-20261024'])fs.mkdirSync(path.join(root,'evidence',dir),{recursive:true});
const all=['published_cpu','resume_parity','controls_cpu','controls_ui_cpu','controls_mutations','story_cpu','story_mutations','boss_patterns_cpu','boss_portraits_cpu','input_cpu','published_edges','published_mutations','touch_handlers_cpu','sword_visual_cpu','death_cpu','tactics_cpu','tactics_mutations','coop_cpu','coop_mutations','movement_cpu','movement_mutations','motion_visual_cpu','motion_projection_cpu','motion_visual_mutations','expansion_enemies_cpu','expansion_stages_cpu','expansion_enemies_mutations','boss_expansion_cpu','boss_expansion_patterns','boss_expansion_mutations','audio_expansion_cpu','audio_expansion_mutations','model_quality_cpu','model_quality_mutations','sengoku_polish_cpu','sengoku_polish_mutations','equipment_visual_cpu','equipment_visual_mutations','camp_state_cpu','camp_state_mutations','cham_shop_ui_cpu','cham_shop_mutations','companions_cpu','companions_mutations','cham_companions_ui_cpu','cham_companions_ui_mutations','camp_progression_cpu','camp_progression_mutations','tools_state_cpu','tools_state_mutations','cham_tools_ui_cpu','cham_tools_ui_mutations','cham_pause_tools_ui_cpu','cham_pause_tools_mutations','kosodoro_cpu','kosodoro_mutations','hero_fx_cpu','encounter_balance_cpu','encounter_balance_mutations','encounter_balance_integration','encounter_balance_integration_mutations','companion_pressure_cpu','campaign_cpu','frenzy_cpu','rounds_cpu'];
all.push('boss_strength_cpu','boss_strength_mutations');
all.push('storybook_v3_cpu','enemy_choreography_cpu','storybook_motion_mutations');
all.push('boss_signatures_cpu','companion_tactics_cpu','terrain_routes_cpu','enemy_arrivals_cpu','adventure_mutations');
all.push('adventure_integration_cpu');
all.push('scenery_craft_cpu','orchestra_cpu','scenery_music_mutations');
all.push('hero_reaction_cpu','puppy_rescue_cpu','companion_rest_cpu','blade_sound_cpu','hero_feedback_mutations');
all.push('mecha_campaign_cpu','champion_combat_cpu','champion_integration_cpu','champion_mutations');
all.push('steppe_commands_cpu','steppe_integration_cpu','steppe_mutations');
all.push('boss_performance_cpu','crossings_cpu','crossings_integration_cpu','boss_crossings_mutations');
all.push('encounter_access_cpu','encounter_visible_progress_cpu','encounter_access_mutations');
all.push('released_grabs_cpu','body_visibility_cpu','released_visibility_mutations');
all.push('defeat_dialogue_cpu','defeat_dialogue_mutations');
all.push('cartoon_reactions_cpu','boss_silhouettes_cpu','cartoon_mutations');
all.push('encounter_recovery_cpu','adventure_paths_cpu','large_traps_cpu','encounter_native_progress_cpu','adventure_repair_mutations');
all.push('layered_routes_cpu','mystic_foes_cpu','residual_visuals_cpu','layers_mutations');
if(!fs.existsSync(path.join(root,'evidence/commands-20261024/coverage-source.json'))){const inventory=spawnSync(process.execPath,[path.join(root,'tools/resume25d-inventory.cjs')],{stdio:'inherit'});if(inventory.status!==0)process.exit(1);}
all.push('mentor_cpu','ink_cpu','ink_mutations');
all.push('fantasy_cpu','fantasy_mutations');
all.push('arts_cpu','arts_mutations','handles_cpu','handles_mutations','finishers_cpu','skyway_cpu');
all.push('tales_cpu','tales_mutations','mad_pup_cpu','mad_pup_mutations','wardrobe_shop_cpu','wardrobe_shop_mutations','wardrobe_visual_cpu','wardrobe_visual_mutations');
const requested=process.argv.slice(2),suites=requested.length?requested:all;
if(suites.some(s=>!all.includes(s)))throw Error('Unknown CPU suite');
const results=[];
for(const suite of suites){console.log('START '+suite);const env={...process.env};if(['published_cpu','resume_parity'].includes(suite))env.INU25D_WITH_STORY='1';else delete env.INU25D_WITH_STORY;
 const run=spawnSync(process.execPath,[path.join(root,'tests/25d',suite+'.cjs')],{env,stdio:'inherit',timeout:300000});results.push({suite,exit:run.status,error:run.error?.message});fs.writeFileSync(path.join(root,'evidence/cpu-regressions.json'),JSON.stringify({limits:'CPU and synthetic DOM only; no browser/trusted touch/real device/human difficulty acceptance',results},null,2));if(run.status!==0)process.exit(1);}
console.log('PASS '+results.length+' CPU suites');
