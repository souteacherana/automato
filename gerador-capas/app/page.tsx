import { Cinzel, Forum } from "next/font/google";
import Gerador from "./Gerador";

const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], weight: ["700", "900"] });
const forum = Forum({ subsets: ["latin", "latin-ext"], weight: "400" });

export default function Pagina() {
  return <Gerador fonteTitulo={cinzel.style.fontFamily} fonteArroba={forum.style.fontFamily} />;
}
