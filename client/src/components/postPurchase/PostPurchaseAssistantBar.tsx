import { dispatchOpenAssistant } from "../../utils/assistantBridge";

import { buildPostPurchaseAssistantNotify } from "../../utils/postPurchaseAssistant";

import { buildCoverageHintClause, type CoverageHintInput } from "../../utils/coverageHint";



interface PostPurchaseAssistantBarProps extends CoverageHintInput {

  recipeName?: string;

  recipeId?: string;

  productCount?: number;

}



export default function PostPurchaseAssistantBar({

  recipeName,

  recipeId,

  productCount,

  coverage_ratio,

  main_match_count,

  main_total,

  missing_count,

  missing_on_sale,

  match_count,

}: PostPurchaseAssistantBarProps) {

  const coverageHint = buildCoverageHintClause({

    coverage_ratio,

    main_match_count,

    main_total,

    missing_count,

    missing_on_sale,

    match_count,

  });



  const handleAsk = () => {

    if (recipeId && recipeName) {

      dispatchOpenAssistant(

        buildPostPurchaseAssistantNotify({

          recipeId,

          recipeName,

          productCount,

          coverage_ratio,

          main_match_count,

          main_total,

          missing_count,

          missing_on_sale,

          match_count,

        })

      );

      return;

    }



    dispatchOpenAssistant(undefined);

  };



  return (

    <div className="pdd-post-assistant-bar mx-3 mt-3">

      <button type="button" className="pdd-post-assistant-inner" onClick={handleAsk}>

        <span className="pdd-post-assistant-avatar" aria-hidden>

          宁

        </span>

        <span className="min-w-0 flex-1 text-left">

          <span className="block text-sm font-semibold text-wx-text">小宁帮您看做法</span>

          <span className="mt-0.5 block truncate text-xs text-wx-secondary">

            {recipeName

              ? coverageHint

                ? `首推「${recipeName}」· ${coverageHint}`

                : `不懂步骤随时问 · 首推「${recipeName}」`

              : "不懂步骤、换菜、晒图都可以问我"}

          </span>

        </span>

        <span className="pdd-post-assistant-cta">问小宁</span>

      </button>

    </div>

  );

}


