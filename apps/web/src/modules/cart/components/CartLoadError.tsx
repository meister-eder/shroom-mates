import { reloadCart } from "@lib/stores/cart";
import { MatesEyes } from "@modules/common/components/MatesEyes";

/** The saved cart could not be fetched (outage, offline). */
export const CartLoadError = () => (
  <div className="shop-page">
    <div className="shop-notice" role="alert">
      <MatesEyes size={180} alt="" className="shop-eyes" />
      <h1 className="shop-h1 shop-h1--sm">Pilzkorb gerade nicht erreichbar</h1>
      <p className="shop-notice-copy">
        Deine Produkte sind noch da, wir können sie nur gerade nicht laden.
      </p>
      <button type="button" className="btn btn--primary" onClick={reloadCart}>
        Erneut versuchen
      </button>
    </div>
  </div>
);
