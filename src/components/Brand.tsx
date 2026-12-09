import aquatraceLogo from "@/assets/aquatrace-logo.svg?no-inline";

export function Brand() {
  return (
    <div className="brand">
      <img className="brand-symbol" src={aquatraceLogo} alt="" />
      <span>AquaTrace</span>
    </div>
  );
}
