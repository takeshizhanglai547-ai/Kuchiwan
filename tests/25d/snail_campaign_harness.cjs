'use strict';const {fixture}=require('./boss_combat_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm');
function setup(hero='inu',withTales=false,prison=false){
 const f=fixture(hero),{G,env}=f,c=env.c,canvas=c.document.createElement;
 class Element{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.style={setProperty(k,v){this[k]=v;}};this.attrs={};this.listeners={};this.classList={add(){},remove(){},toggle(){},contains(){return false;}};this.textContent='';}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}prepend(node){node.parent=this;this.children.unshift(node);}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){this.listeners[k]=fn;}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}focus(){c.document.activeElement=this;}}
 c.document.createElement=tag=>tag==='canvas'?canvas(tag):new Element(tag);c.document.head=new Element('head');c.document.body=new Element('body');
 G.ui={banner(){},bossBar(){}};G.game.heroId=hero;G.game.stageIndex=46;
 for(const name of ['43_snail_models','43_snail_campaign',...(withTales?['38_mystic_foes','39_scenery_craft','43_tales_campaign','43_tales_models','43_tales_scenery',...(prison?['43_z_prison']:[]),'43_zy_mad_foes','49_boss_signatures','49_enemy_choreography','49_enemy_reactions','49_z_boss_performance']:[]),'78_map_art','79_story_comic','79_storybook_art','82_story_events','70_audio','97_painted_story','98_campaign_presentation','99_chapter_dialogue','99_proverbs','99_storybook_revision'])vm.runInContext(readModule(name+'.js'),c,{filename:name});
 return f;
}
module.exports={setup};
