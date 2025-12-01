DataTable.feature.register('columnFilter', function (settings, opts) {
    let options = $.extend({
        className: 'btn btn-primary btn-sm ms-2',
        searchInputGroup: false
    }, opts)

    let api = new DataTable.Api(settings)

    let stateByCol = new Map()
    settings._columnFilterState = stateByCol

    function applyFilter() {
        let anyFilterApplied = false
        api.columns().every(function () {
            let column = this
            let colState = stateByCol.get(column.index())
            let entries = colState ? colState.entries : []
            let selectedValues = entries.filter(en => en[2] === true).map(en => en[0])

            if (selectedValues.length > 0) {
                let regex = '^(' + selectedValues.map(v => $.fn.dataTable.util.escapeRegex(v)).join('|') + ')$'
                column.search(regex, true, false)
                anyFilterApplied = true
            } else {
                column.search('')
            }
        })

        api.draw()

        $button.html(anyFilterApplied ? '<i class="bi bi-funnel-fill"></i>' : '<i class="bi bi-funnel"></i>')

    }

    if (!DataTable.Api.hasOwnProperty('columnFilter')) {
        DataTable.Api.register('exportColumnFilter()', function () {
            return new Map(
                Array.from(stateByCol, ([key, value]) => [key, JSON.parse(JSON.stringify(value))])
            )
        })

        DataTable.Api.register('importColumnFilter()', function (filterState) {
            stateByCol = filterState
            return this
        })

        DataTable.Api.register('applyColumnFilter()', function () {
            applyFilter()
            return this
        })
    }

    let $container = $('<div>')
    let $button = $('<button>', {
        type: 'button',
        class: options.className,
        html: '<i class="bi bi-funnel"></i>'
    })

    let modalId = 'dtColumnFilterModal-' + settings.nTable.id

    let modalHtml = `
      <div class="modal fade" id="${modalId}" tabindex="-1" aria-labelledby="${modalId}Label" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title" id="${modalId}Label">Filter Columns</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3" id="${modalId}-grid"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-danger" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary apply-filters">Apply</button>
            </div>
          </div>
        </div>
      </div>
    `
    $(settings.nTableWrapper).append(modalHtml)

    function buildColumnFilter(column) {
        let data = column.data().toArray()
        let counts = {}
        $.each(data, function (_, val) {
            counts[val] = (counts[val] || 0) + 1
        })

        const existing = stateByCol.get(column.index())
        let entries = existing?.entries
            ? existing.entries
            : $.map(Object.entries(counts), function ([val, count]) {
                return [[val, count, false]]
            })

        stateByCol.set(column.index(), { entries })

        let currentAlphaState = 0
        let currentCountState = 0
        let searchTerm = ""

        let $card = $('<div>', { class: 'col-md-6 col-lg-4 col-xl-3' })
        $card.html(`
            <div class="d-flex justify-content-between align-items-center mb-1">
                <label for="filter-${column.index()}-search" class="form-label mb-0">
                    ${api.column(column.index()).header().textContent}
                </label>
                <span><span class="selected-count">0</span>/${entries.length}</span>
            </div>
            <div class="input-group input-group-sm mb-3">
                <input type="search" class="form-control" placeholder="Search..." id="filter-${column.index()}-search">
                <button type="button" class="btn btn-outline-secondary sort-alpha" title="Sort A–Z">
                    <i class="bi bi-sort-alpha-down fs-6"></i>
                </button>
                <button type="button" class="btn btn-outline-secondary sort-count" title="Sort by Count">
                    <i class="bi bi-sort-numeric-down fs-6"></i>
                </button>
                <button type="button" class="btn btn-outline-secondary toggle-entries" title="Toggle Entries">
                    <i class="bi bi-eye-fill fs-6"></i>
                </button>
                <button type="button" class="btn btn-outline-secondary clear-selection" title="Clear Selection">
                    <i class="bi bi-x-circle fs-6"></i>
                </button>                
            </div>
            <div class="overflow-auto card values-list-wrapper" style="height:200px;">
                <ul class="list-group list-group-flush values-list"></ul>
            </div>
        `)

        const $selectedCounter = $card.find(".selected-count")
        let $list = $card.find('.values-list')

        function renderItems() {
            $list.empty()
            $selectedCounter.text(entries.filter(en => en[2] === true).length)

            let $liSelectAll = $(`
                <li class="list-group-item d-flex justify-content-between align-items-center">
                    <div class="form-check">
                        <input class="form-check-input select-all" type="checkbox" value="selectAll" id="chk-${column.index()}-selectAll">
                        <label class="form-check-label stretched-link" for="chk-${column.index()}-selectAll">Select All</label>
                    </div>
                </li>
            `)
            $list.append($liSelectAll)

            let allSelected = entries.length > 0 && entries.every(en => en[2] === true)
            $liSelectAll.find('.select-all').prop('checked', allSelected)

            $liSelectAll.on('change', function (e) {
                let checked = $(e.target).prop('checked')
                $.each(entries, function (_, en) { en[2] = checked })
                renderItems(entries)
            })

            let filtered = entries.filter(([val]) => val.toLowerCase().includes(searchTerm))

            let sorted = [...filtered]
            if (currentCountState === 1) sorted.sort((a, b) => a[1] - b[1])
            else if (currentCountState === 2) sorted.sort((a, b) => b[1] - a[1])

            if (currentAlphaState === 1) sorted.sort((a, b) => a[0].localeCompare(b[0]))
            else if (currentAlphaState === 2) sorted.sort((a, b) => b[0].localeCompare(a[0]))

            $.each(sorted, function (idx, [val, count, selected]) {
                let $li = $(`
                    <li class="list-group-item d-flex justify-content-between align-items-center">
                        <div class="form-check">
                            <input class="form-check-input value-checkbox" type="checkbox" value="${val}" id="chk-${column.index()}-${idx}" ${selected ? 'checked' : ''}>
                            <label class="form-check-label stretched-link" for="chk-${column.index()}-${idx}">${val}</label>
                        </div>
                        <span class="badge bg-secondary rounded-pill">${count}</span>
                    </li>
                `)
                $list.append($li)
            })

            $list.find('.value-checkbox').on('change', function () {
                let val = $(this).val()
                let entry = entries.find(en => en[0] === val)
                if (entry) entry[2] = $(this).prop('checked')

                let allSelected = entries.length > 0 && entries.every(en => en[2] === true)
                $liSelectAll.find('.select-all').prop('checked', allSelected)
                $selectedCounter.text(entries.filter(en => en[2] === true).length)
            })
        }

        renderItems()

        $card.find('input[type=search]').on('input', function () {
            searchTerm = $(this).val().toLowerCase()
            renderItems(entries)
        })

        let $alphaBtn = $card.find('.sort-alpha')
        let $countBtn = $card.find('.sort-count')
        let $toggleBtn = $card.find('.toggle-entries')
        let $clearBtn = $card.find(".clear-selection")

        $alphaBtn.on('click', function () {
            currentAlphaState = (currentAlphaState + 1) % 3
            if (currentAlphaState === 0) {
                $alphaBtn.addClass("btn-outline-secondary").removeClass("btn-secondary")
                $alphaBtn.html(`<i class="bi bi-sort-alpha-down fs-6"></i>`)
            }
            else if (currentAlphaState === 1) {
                $alphaBtn.removeClass("btn-outline-secondary").addClass("btn-secondary")
                $alphaBtn.html(`<i class="bi bi-sort-alpha-down fs-6"></i>`)
            }
            else {
                $alphaBtn.removeClass("btn-outline-secondary").addClass("btn-secondary")
                $alphaBtn.html(`<i class="bi bi-sort-alpha-up fs-6"></i>`)
            }
            renderItems()
        })

        $countBtn.on('click', function () {
            currentCountState = (currentCountState + 1) % 3
            if (currentCountState === 0) {
                $countBtn.addClass("btn-outline-secondary").removeClass("btn-secondary")
                $countBtn.html(`<i class="bi bi-sort-numeric-down fs-6"></i>`)
            }
            else if (currentCountState === 1) {
                $countBtn.removeClass("btn-outline-secondary").addClass("btn-secondary")
                $countBtn.html(`<i class="bi bi-sort-numeric-down fs-6"></i>`)
            }
            else {
                $countBtn.removeClass("btn-outline-secondary").addClass("btn-secondary")
                $countBtn.html(`<i class="bi bi-sort-numeric-up fs-6"></i>`)
            }
            renderItems()
        })

        $toggleBtn.on('click', function () {
            const $wrapper = $card.find('.values-list-wrapper')
            const visible = $wrapper.toggle().is(":visible")
            $toggleBtn
                .toggleClass("btn-outline-secondary", visible)
                .toggleClass("btn-secondary", !visible)
                .html(`<i class="bi ${visible ? 'bi-eye-fill' : 'bi-eye-slash-fill'} fs-6"></i>`)
        })

        $clearBtn.on("click", function () {
            entries.forEach(en => en[2] = false)
            renderItems()
        })

        return $card[0]
    }

    $button.on('click', function () {
        let $modalEl = $('#' + modalId)
        let $grid = $modalEl.find('#' + modalId + '-grid')
        $grid.empty()

        api.columns().every(function () {
            $grid.append(buildColumnFilter(this))
        })

        let modal = new bootstrap.Modal($modalEl[0])
        modal.show()
    })

    let $modalEl = $('#' + modalId)
    $modalEl.find('.apply-filters').on('click', function () {
        applyFilter()
        let modal = bootstrap.Modal.getInstance($modalEl[0])
        modal.hide()
    })

    $container.append($button)
    return $container[0]
})