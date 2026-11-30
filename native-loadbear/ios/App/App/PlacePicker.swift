import UIKit
import MapKit

/// Choose and confirm one of her places: search Apple Maps (shops, shopping centres, post offices, parcel lockers), or press and
/// hold on the map to drop a pin. The circle shows roughly where the reminder starts. Nothing is saved until she taps "Use this
/// place"; the web app then saves it to Load Bear.
final class PlacePickerController: UIViewController, UISearchBarDelegate, MKLocalSearchCompleterDelegate, UITableViewDataSource, UITableViewDelegate, MKMapViewDelegate {
    private let done: ([String: Any]?) -> Void
    private var finished = false
    private let near: CLLocationCoordinate2D?
    private let map = MKMapView()
    private let search = UISearchBar()
    private let table = UITableView()
    private let completer = MKLocalSearchCompleter()
    private var results: [MKLocalSearchCompletion] = []
    private var chosen: (name: String, coordinate: CLLocationCoordinate2D, address: String?, category: String?)?

    init(near: CLLocationCoordinate2D?, done: @escaping ([String: Any]?) -> Void) {
        self.near = near
        self.done = done
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("Not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Choose the place"
        view.backgroundColor = .systemBackground
        isModalInPresentation = true
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target: self, action: #selector(cancel))
        navigationItem.rightBarButtonItem = UIBarButtonItem(title: "Use this place", style: .done, target: self, action: #selector(confirm))
        navigationItem.rightBarButtonItem?.isEnabled = false

        search.placeholder = "Search for a shop or centre"
        search.delegate = self
        search.autocapitalizationType = .words
        map.delegate = self
        map.pointOfInterestFilter = .includingAll
        map.addGestureRecognizer(UILongPressGestureRecognizer(target: self, action: #selector(dropPin(_:))))
        table.dataSource = self
        table.delegate = self
        table.register(UITableViewCell.self, forCellReuseIdentifier: "r")
        table.keyboardDismissMode = .onDrag

        for v in [search, map, table] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(v) }
        NSLayoutConstraint.activate([
            search.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            search.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            search.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            map.topAnchor.constraint(equalTo: search.bottomAnchor),
            map.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            map.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            map.heightAnchor.constraint(equalTo: view.heightAnchor, multiplier: 0.38),
            table.topAnchor.constraint(equalTo: map.bottomAnchor),
            table.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            table.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            table.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        // Search near the place being moved, else near where she was last seen (if the app may know), else Sydney.
        let centre = near ?? CLLocationManager().location?.coordinate ?? CLLocationCoordinate2D(latitude: -33.8688, longitude: 151.2093)
        let region = MKCoordinateRegion(center: centre, latitudinalMeters: 15000, longitudinalMeters: 15000)
        map.setRegion(region, animated: false)
        completer.delegate = self
        completer.region = region
        completer.resultTypes = [.pointOfInterest, .address]
        search.becomeFirstResponder()
    }

    func searchBar(_ searchBar: UISearchBar, textDidChange searchText: String) {
        completer.region = map.region
        completer.queryFragment = searchText
    }
    func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) { results = completer.results; table.reloadData() }
    func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) { results = []; table.reloadData() }

    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { results.count }
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .subtitle, reuseIdentifier: "r")
        cell.textLabel?.text = results[indexPath.row].title
        cell.detailTextLabel?.text = results[indexPath.row].subtitle
        cell.detailTextLabel?.textColor = .secondaryLabel
        return cell
    }
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        search.resignFirstResponder()
        MKLocalSearch(request: MKLocalSearch.Request(completion: results[indexPath.row])).start { [weak self] response, _ in
            guard let self = self, let item = response?.mapItems.first else { return }
            self.choose(name: item.name ?? self.results[indexPath.row].title, coordinate: item.placemark.coordinate,
                        address: item.placemark.title, category: item.pointOfInterestCategory?.rawValue)
        }
    }

    @objc private func dropPin(_ g: UILongPressGestureRecognizer) {
        guard g.state == .began else { return }
        let c = map.convert(g.location(in: map), toCoordinateFrom: map)
        let typed = (search.text ?? "").trimmingCharacters(in: .whitespaces)
        choose(name: typed.isEmpty ? (chosen?.name ?? "My place") : typed, coordinate: c, address: nil, category: nil)
        CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: c.latitude, longitude: c.longitude)) { [weak self] marks, _ in
            guard let self = self, let m = marks?.first, var cur = self.chosen else { return }
            cur.address = [m.subThoroughfare, m.thoroughfare, m.locality].compactMap { $0 }.joined(separator: " ")
            self.chosen = cur
        }
    }

    private func choose(name: String, coordinate: CLLocationCoordinate2D, address: String?, category: String?) {
        chosen = (name, coordinate, address, category)
        map.removeAnnotations(map.annotations)
        map.removeOverlays(map.overlays)
        let pin = MKPointAnnotation()
        pin.coordinate = coordinate
        pin.title = name
        map.addAnnotation(pin)
        map.addOverlay(MKCircle(center: coordinate, radius: 150))
        map.setRegion(MKCoordinateRegion(center: coordinate, latitudinalMeters: 900, longitudinalMeters: 900), animated: true)
        title = name
        navigationItem.rightBarButtonItem?.isEnabled = true
    }

    func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
        let r = MKCircleRenderer(overlay: overlay)
        r.fillColor = UIColor.systemOrange.withAlphaComponent(0.15)
        r.strokeColor = UIColor.systemOrange
        r.lineWidth = 1.5
        return r
    }

    @objc private func confirm() {
        guard let c = chosen else { return }
        finish(["name": c.name, "lat": c.coordinate.latitude, "lng": c.coordinate.longitude,
                "address": c.address ?? NSNull(), "category": c.category ?? NSNull()])
    }
    @objc private func cancel() { finish(nil) }

    private func finish(_ result: [String: Any]?) {
        guard !finished else { return }
        finished = true
        dismiss(animated: true) { self.done(result) }
    }
}
