import React from 'react';
import { AlertCircle, Camera, Package, Search, Stethoscope } from 'lucide-react';
import { formatNPR } from '@/utils/formatters';

export default function PosProductGrid({
  searchTerm,
  onSearchChange,
  onScanEnter,
  onOpenCamera,
  showCamera = true,
  showServices = false,
  services = [],
  onAddService,
  selectedCategory,
  onSelectCategory,
  categories,
  medicines,
  isLoading,
  onAddMedicine,
}) {
  const isExpiringSoon = (expiry) =>
    expiry && new Date(expiry).getTime() < Date.now() + 30 * 24 * 60 * 60 * 1000;

  const isServicesTab = showServices && selectedCategory === '__services__';

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow min-h-[400px]">
      <div className="space-y-3 border-b border-gray-100 bg-gray-50/60 p-3.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
            <input
              id="pos-search-input"
              type="text"
              placeholder="Scan barcode or search medicine name / generic..."
              autoFocus
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={onScanEnter}
              className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
          {showCamera && (
            <button
              type="button"
              onClick={onOpenCamera}
              title="Scan with Camera"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Camera size={16} />
              <span className="hidden sm:inline">Cam</span>
            </button>
          )}
        </div>

        {(categories.length > 0 || showServices) && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                selectedCategory === 'all'
                  ? 'bg-teal-700 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              All Items
            </button>
            {showServices && (
              <button
                type="button"
                onClick={() => onSelectCategory('__services__')}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  isServicesTab
                    ? 'bg-indigo-700 text-white'
                    : 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                <Stethoscope size={12} /> Services ({services.length})
              </button>
            )}
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                  selectedCategory === cat
                    ? 'bg-teal-700 text-white'
                    : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {isServicesTab ? (
          services.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-gray-400">
              <Stethoscope size={36} className="mb-2 text-indigo-200" />
              <p className="text-sm font-medium text-gray-700">No services added yet</p>
              <p className="mt-0.5 text-xs">Add Dressing, Injection, BP Check, or Doctor Fee in Services.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {services.map((svc) => (
                <button
                  key={svc._id}
                  type="button"
                  onClick={() => onAddService?.(svc)}
                  className="flex flex-col justify-between rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 text-left transition hover:border-indigo-500 hover:bg-indigo-50"
                >
                  <div>
                    <div className="line-clamp-1 text-sm font-bold text-gray-900">{svc.name}</div>
                    <div className="text-[11px] capitalize text-indigo-700">{svc.category} service</div>
                  </div>
                  <div className="mt-2.5 flex items-end justify-between">
                    <span className="text-[10px] font-semibold uppercase text-indigo-600">Non-stock</span>
                    <span className="text-sm font-bold tabular-nums text-indigo-800">{formatNPR(svc.price)}</span>
                  </div>
                </button>
              ))}
            </div>
          )
        ) : isLoading ? (
          <div className="py-12 text-center text-sm text-gray-500">Loading medicines...</div>
        ) : medicines.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-gray-400">
            <Package size={40} className="mb-2 text-gray-300" />
            <p className="text-sm font-medium text-gray-700">No medicines found</p>
            <p className="mt-0.5 text-xs">Try another name, generic, or barcode.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {medicines.map((med) => {
              const outOfStock = (med.currentStock || 0) <= 0;
              const soon = isExpiringSoon(med.nearestExpiry);
              return (
                <button
                  key={med._id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddMedicine(med)}
                  className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                    outOfStock
                      ? 'cursor-not-allowed border-gray-100 bg-gray-50 opacity-55'
                      : 'border-gray-200 bg-white hover:border-teal-500 hover:bg-teal-50/30 active:scale-[0.99]'
                  }`}
                >
                  <div>
                    <div className="line-clamp-1 text-sm font-bold text-gray-900">{med.name}</div>
                    {med.genericName && (
                      <div className="line-clamp-1 text-[11px] text-gray-500">{med.genericName}</div>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-end justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-gray-600">
                        {outOfStock ? 'Out of stock' : `${med.currentStock} ${med.unit || 'unit'}`}
                      </div>
                      {soon && !outOfStock && (
                        <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                          <AlertCircle size={10} /> Expiring soon
                        </div>
                      )}
                      {med.expiredStock > 0 && (
                        <div className="mt-0.5 text-[10px] font-semibold text-red-600">
                          {med.expiredStock} expired (blocked)
                        </div>
                      )}
                    </div>
                    <div className="text-sm font-bold tabular-nums text-teal-700">
                      {formatNPR(med.sellingPrice || 0)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
