import ProductSearchBar from "../ProductSearchBar";
import StoreBrand from "../StoreBrand";
interface HomeStoreHeaderProps {

  searchValue: string;

  onSearchChange: (value: string) => void;

  resultCount?: number;

}



export default function HomeStoreHeader({

  searchValue,

  onSearchChange,

  resultCount,

}: HomeStoreHeaderProps) {

  return (

    <header className="pdd-header">

      <div className="pdd-header-top">

        <StoreBrand />

        <span className="pdd-member-tag">会员专享</span>

      </div>

      <div className="pdd-search">

        <ProductSearchBar

          value={searchValue}

          onChange={onSearchChange}

          resultCount={resultCount}

          placeholder="搜索商品（中文或拼音）"

        />

      </div>

    </header>

  );

}

