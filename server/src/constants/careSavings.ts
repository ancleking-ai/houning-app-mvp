/** 家庭 · 心意罐目标模板 */

export type CareGoalAudience = "parent" | "child";



export interface CareGoalTemplateDef {

  template_id: string;

  audience: CareGoalAudience;

  title: string;

  subtitle: string;

  product_id: string;

  default_beneficiary_label: string;

  compliance_note: string;

}



export const CARE_GOAL_AUDIENCE_LABELS: Record<CareGoalAudience, string> = {

  parent: "给爸妈",

  child: "给孩子",

};



export const CARE_GOAL_TEMPLATES: CareGoalTemplateDef[] = [

  {

    template_id: "for_parent_calcium",

    audience: "parent",

    title: "给爸妈 · 补钙日常",

    subtitle: "帮妈妈把日常营养攒齐，腰酸腿软少担心",

    product_id: "P061",

    default_beneficiary_label: "妈妈",

    compliance_note: "日常营养补充食品，不替代药物与治疗",

  },

  {

    template_id: "for_parent_protein",

    audience: "parent",

    title: "给爸妈 · 优质蛋白",

    subtitle: "爸不爱吃肉，换种方式补蛋白",

    product_id: "P062",

    default_beneficiary_label: "爸爸",

    compliance_note: "日常营养补充食品，不替代药物与治疗",

  },

  {

    template_id: "for_child_growth_milk",

    audience: "child",

    title: "给孩子 · 成长牛奶",

    subtitle: "长个儿关键期，每天一杯好吸收",

    product_id: "P063",

    default_beneficiary_label: "宝贝",

    compliance_note: "儿童营养食品，请按说明食用，不替代药物与治疗",

  },

  {

    template_id: "for_child_dha_snack",

    audience: "child",

    title: "给孩子 · DHA 小食",

    subtitle: "挑嘴也爱吃，顺手补点 DHA",

    product_id: "P064",

    default_beneficiary_label: "小朋友",

    compliance_note: "儿童营养食品，请按说明食用，不替代药物与治疗",

  },

];



export const CARE_GOAL_PRODUCT_IDS = ["P061", "P062", "P063", "P064"] as const;



export function getCareGoalTemplate(templateId: string): CareGoalTemplateDef | undefined {

  return CARE_GOAL_TEMPLATES.find((item) => item.template_id === templateId);

}



export function getCareGoalAudienceLabel(audience: string): string {

  if (audience === "parent" || audience === "child") {

    return CARE_GOAL_AUDIENCE_LABELS[audience];

  }

  return "心意目标";

}


